/**
 * Notebook Editor: renders the Notebook tab UI with sources, chat, and preview.
 */

import { $, $$, debounce } from './utils.js';
import { indexLessonPlan, searchSources, groupByKind } from './notebook-sources.js';
import { notebookChat, notebookBuildSlides, notebookModifySlides } from './notebook-agent.js';
import { applySlidePatches, buildDefaultDeck } from './notebook-ops.js';
import { generateAudioOverview } from './notebook-audio.js';
import { createAIProvider, providerPreset } from './ai.js';
import { getTemplate, dayLabelsFor, worksheetCodesFor } from './templates.js';
import { state, persist, saveDraft } from './state.js';
import { normalizeKit } from './ir.js';
import { renderSlidesEditor } from './editor.js';
import { exportSlidesPptx } from './export.js';

let notebookState = {
  chunks: [],
  selectedSourceIds: new Set(),
  chatHistory: [],
  isGenerating: false,
  currentMode: 'chat', // 'chat' | 'build' | 'modify'
};

export function renderNotebookEditor(container, { ir, slides, worksheets, design }) {
  notebookState.chunks = indexLessonPlan(ir, slides, worksheets);
  notebookState.selectedSourceIds.clear();
  notebookState.chatHistory = [];

  container.innerHTML = `
    <div class="notebook-panel">
      <!-- Sources Panel -->
      <aside class="notebook-sources" id="notebook-sources">
        <div class="notebook-sources-header">
          <span class="notebook-sources-title">Sources</span>
          <span class="notebook-source-count">${notebookState.chunks.length} chunks</span>
        </div>
        <div id="notebook-sources-list"></div>
      </aside>

      <!-- Chat/Builder Panel -->
      <section class="notebook-chat" id="notebook-chat">
        <header class="notebook-chat-header">
          <div class="notebook-chat-title">Notebook Assistant</div>
          <div class="notebook-chat-subtitle">Ask about the plan or request slide changes</div>
        </header>
        <div class="notebook-chat-messages" id="notebook-chat-messages"></div>
        <div class="notebook-chat-input-area">
          <div class="notebook-chat-input-row">
            <textarea class="notebook-chat-input" id="notebook-chat-input" placeholder="Ask about the lesson plan, or say: 'Build a vocabulary slide for Tuesday's key terms'..."></textarea>
          </div>
          <div class="notebook-chat-actions">
            <button class="btn notebook-chat-btn primary" id="notebook-btn-send" type="button">Send</button>
            <button class="btn notebook-chat-btn ghost" id="notebook-btn-build" type="button">Build Slides</button>
            <button class="btn notebook-chat-btn ghost" id="notebook-btn-modify" type="button">Modify Slides</button>
            <button class="btn notebook-chat-btn ghost" id="notebook-btn-audio" type="button">Audio Overview</button>
            <button class="btn notebook-chat-btn ghost" id="notebook-btn-export" type="button" disabled>Export .pptx</button>
            <button class="btn notebook-chat-btn ghost" id="notebook-btn-apply" type="button" disabled>Apply to Slides Tab</button>
          </div>
        </div>
      </section>

      <!-- Preview Panel -->
      <aside class="notebook-preview" id="notebook-preview">
        <div class="notebook-preview-header">
          <span class="notebook-preview-title">Deck Preview</span>
          <span id="notebook-preview-count">0 slides</span>
        </div>
        <div class="notebook-preview-deck" id="notebook-preview-deck">
          <div class="notebook-preview-empty">No slides yet. Click "Build Slides" or start chatting.</div>
        </div>
      </aside>
    </div>
  `;

  bindNotebookEvents({ ir, slides, worksheets, design });
  renderSourcesList();
  renderPreview(slides);
  addWelcomeMessage();
}

function bindNotebookEvents({ ir, slides, worksheets, design }) {
  const sendBtn = $('#notebook-btn-send');
  const buildBtn = $('#notebook-btn-build');
  const modifyBtn = $('#notebook-btn-modify');
  const audioBtn = $('#notebook-btn-audio');
  const exportBtn = $('#notebook-btn-export');
  const applyBtn = $('#notebook-btn-apply');
  const input = $('#notebook-chat-input');

  sendBtn?.addEventListener('click', () => handleChat(input.value.trim(), { ir, slides, worksheets, design }));
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleChat(input.value.trim(), { ir, slides, worksheets, design });
    }
  });

  buildBtn?.addEventListener('click', () => handleBuildSlides({ ir, slides, worksheets, design }));
  modifyBtn?.addEventListener('click', () => handleModifySlides({ ir, slides, worksheets, design }));
  audioBtn?.addEventListener('click', () => handleAudioOverview({ ir, slides, design }));
  exportBtn?.addEventListener('click', () => handleExport(slides));
  applyBtn?.addEventListener('click', () => handleApplyToSlidesTab(slides));
}

async function handleChat(query, { ir, slides, worksheets, design }) {
  if (!query || notebookState.isGenerating) return;
  const input = $('#notebook-chat-input');
  input.value = '';
  input.disabled = true;

  addMessage('user', query);

  notebookState.isGenerating = true;
  updateButtonStates(true);

  try {
    const provider = getProvider();
    const result = await notebookChat(provider, notebookState.chunks, notebookState.chatHistory, query);

    addMessage('assistant', result, result.citations);
    notebookState.chatHistory.push({ user: query, assistant: result });

    // Enable export/apply if we have slides
    const hasSlides = slides?.length > 0;
    $('#notebook-btn-export').disabled = !hasSlides;
    $('#notebook-btn-apply').disabled = !hasSlides;
  } catch (e) {
    console.error('Notebook chat error:', e);
    addMessage('assistant', `Error: ${e.message}`);
  } finally {
    notebookState.isGenerating = false;
    updateButtonStates(false);
    input.disabled = false;
    input.focus();
  }
}

async function handleBuildSlides({ ir, slides, worksheets, design }) {
  if (notebookState.isGenerating) return;

  const provider = getProvider();
  const dayLabels = ir?.days || ['Day 1'];
  const worksheetCodes = worksheetCodesFor(dayLabels.length);

  notebookState.isGenerating = true;
  updateButtonStates(true);
  addMessage('assistant', 'Building slide deck from the lesson plan…');

  try {
    const result = await notebookBuildSlides(provider, notebookState.chunks, dayLabels, worksheetCodes, slides, 'Build a complete slide deck following the deck arc: week-at-a-glance, day dividers, key ideas, worksheet activities, recap, closing.');

    if (result.patches?.length) {
      const { slides: newSlides, issues } = applySlidePatches([], result.patches, { dayLabels, worksheetCodes });
      if (issues.length) {
        addMessage('assistant', `Built ${newSlides.length} slides with ${issues.length} warnings.`, result.citations);
        issues.forEach(iss => console.warn('Slide validation:', iss.message));
      } else {
        addMessage('assistant', `Built ${newSlides.length} slides successfully.`, result.citations);
      }

      // Update state and preview
      state.slides = newSlides;
      saveDraft();
      renderPreview(newSlides);
      $('#notebook-btn-export').disabled = false;
      $('#notebook-btn-apply').disabled = false;
    }
  } catch (e) {
    console.error('Build slides error:', e);
    addMessage('assistant', `Build failed: ${e.message}`);
  } finally {
    notebookState.isGenerating = false;
    updateButtonStates(false);
  }
}

async function handleModifySlides({ ir, slides, worksheets, design }) {
  const input = $('#notebook-chat-input');
  const query = input.value.trim();
  if (!query || notebookState.isGenerating) return;

  input.value = '';
  input.disabled = true;
  addMessage('user', query);

  notebookState.isGenerating = true;
  updateButtonStates(true);

  try {
    const provider = getProvider();
    const dayLabels = ir?.days || ['Day 1'];
    const worksheetCodes = worksheetCodesFor(dayLabels.length);

    const result = await notebookModifySlides(provider, notebookState.chunks, dayLabels, worksheetCodes, slides, query);

    if (result.patches?.length) {
      const { slides: newSlides, issues } = applySlidePatches(slides, result.patches, { dayLabels, worksheetCodes });
      if (issues.length) {
        addMessage('assistant', `Applied changes with ${issues.length} warnings.`, result.citations);
      } else {
        addMessage('assistant', 'Slides updated.', result.citations);
      }

      state.slides = newSlides;
      saveDraft();
      renderPreview(newSlides);
    } else {
      addMessage('assistant', result.response || 'No changes made.', result.citations);
    }
  } catch (e) {
    console.error('Modify slides error:', e);
    addMessage('assistant', `Modify failed: ${e.message}`);
  } finally {
    notebookState.isGenerating = false;
    updateButtonStates(false);
    input.disabled = false;
    input.focus();
  }
}

async function handleAudioOverview({ ir, slides, design }) {
  if (notebookState.isGenerating) return;

  notebookState.isGenerating = true;
  updateButtonStates(true);
  addMessage('assistant', 'Generating audio overview…');

  try {
    const provider = getProvider();
    await generateAudioOverview(ir, slides, provider);
    addMessage('assistant', 'Audio overview finished playing.');
  } catch (e) {
    console.error('Audio overview error:', e);
    addMessage('assistant', `Audio failed: ${e.message}. Try enabling Web Speech API in browser settings.`);
  } finally {
    notebookState.isGenerating = false;
    updateButtonStates(false);
  }
}

async function handleExport(slides) {
  if (!slides?.length) return;
  try {
    const kit = { plan: state.ir, slides, worksheets: state.worksheets, design: state.design };
    await exportSlidesPptx(kit);
    addMessage('assistant', 'Presentation exported as .pptx');
  } catch (e) {
    addMessage('assistant', `Export failed: ${e.message}`);
  }
}

function handleApplyToSlidesTab(slides) {
  // The slides are already in state.slides, just switch tabs
  const tabs = $$('.tab');
  tabs.forEach(t => {
    t.classList.toggle('is-active', t.dataset.tab === 'slides');
    t.setAttribute('aria-selected', t.dataset.tab === 'slides');
  });
  $$('.tab-panel').forEach(p => p.hidden = true);
  $('#panel-slides').hidden = false;
  $('#slides-editor').innerHTML = '';
  import('./editor.js').then(m => m.renderSlidesEditor($('#slides-editor'), state.slides, {
    days: state.ir?.days || [],
    subject: state.form?.subject || '',
    gradeLevel: state.form?.gradeLevel || '',
    design: state.design,
    onAddSlide: () => {},
    onChange: () => {},
  }));
  addMessage('assistant', 'Switched to Slides tab. Your deck is ready to edit and export.');
}

function getProvider() {
  const preset = providerPreset(state.settings.provider);
  const key = state.apiKey.trim();
  return createAIProvider({
    config: { features: {}, ai: {} },
    providerId: state.settings.provider,
    apiKey: key,
    model: state.currentModel?.() || '',
  });
}

function addMessage(role, text, citations = [], patches = []) {
  const container = $('#notebook-chat-messages');
  const div = document.createElement('div');
  div.className = `notebook-message ${role}`;

  const avatar = role === 'user' ? 'U' : 'AI';
  const avatarClass = role === 'user' ? 'user' : 'assistant';

  let citationsHtml = '';
  if (citations?.length) {
    citationsHtml = `<div class="notebook-message-citations">${citations.map(c => `<span class="notebook-citation" data-citation="${c}">${c}</span>`).join('')}</div>`;
  }

  let patchesHtml = '';
  if (patches?.length) {
    patchesHtml = `<div class="notebook-message-patches">${patches.map(p => `${p.op}: ${p.index != null ? p.index : ''} ${p.slide?.title || ''}`).join('; ')}</div>`;
  }

  div.innerHTML = `
    <div class="notebook-message-avatar ${avatarClass}">${avatar}</div>
    <div class="notebook-message-content">
      ${escapeHtml(text)}
      ${citationsHtml}
      ${patchesHtml}
    </div>
  `;

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;

  // Bind citation clicks
  div.querySelectorAll('.notebook-citation').forEach(el => {
    el.addEventListener('click', () => {
      const citation = el.dataset.citation;
      highlightSource(citation);
    });
  });
}

function addWelcomeMessage() {
  const container = $('#notebook-chat-messages');
  const div = document.createElement('div');
  div.className = 'notebook-message assistant';
  div.innerHTML = `
    <div class="notebook-message-avatar assistant">AI</div>
    <div class="notebook-message-content">
      Welcome to the Notebook! I have your lesson plan loaded as sources on the left.
      <br><br>
      <strong>Try asking:</strong>
      <ul style="margin: 8px 0 0 18px; font-size: 12px; line-height: 1.8;">
        <li>"What are the objectives for Monday?"</li>
        <li>"Summarize the assessment section"</li>
        <li>"Build a vocabulary slide for Tuesday's key terms"</li>
        <li>"Create the full slide deck for this week"</li>
        <li>"Reorder slides for 5E model"</li>
        <li>"Add a formative check slide after each activity"</li>
      </ul>
      Or click <strong>Build Slides</strong> to generate the complete deck automatically.
    </div>
  `;
  container.appendChild(div);
}

function renderSourcesList() {
  const container = $('#notebook-sources-list');
  const groups = groupByKind(notebookState.chunks);

  const kindOrder = ['meta', 'section', 'bow', 'quiz', 'slides', 'worksheets'];
  const kindLabels = {
    meta: 'Overview',
    section: 'Plan Sections',
    bow: 'Budget of Work',
    quiz: 'Quiz',
    slides: 'Current Slides',
    worksheets: 'Worksheets',
  };

  let html = '';
  for (const kind of kindOrder) {
    const chunks = groups[kind];
    if (!chunks?.length) continue;
    html += `<div class="notebook-source-group"><div class="notebook-source-group-label">${kindLabels[kind]}</div>`;
    for (const chunk of chunks) {
      const active = notebookState.selectedSourceIds.has(chunk.id) ? ' active' : '';
      html += `
        <div class="notebook-source-item${active}" data-source-id="${chunk.id}" title="${chunk.title}">
          <div class="notebook-source-item-title">${chunk.title}</div>
          <div class="notebook-source-item-snippet">${chunk.snippet || chunk.text.slice(0, 120)}</div>
        </div>
      `;
    }
    html += '</div>';
  }
  container.innerHTML = html;

  container.querySelectorAll('.notebook-source-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.sourceId;
      if (notebookState.selectedSourceIds.has(id)) {
        notebookState.selectedSourceIds.delete(id);
        item.classList.remove('active');
      } else {
        notebookState.selectedSourceIds.add(id);
        item.classList.add('active');
      }
    });
  });
}

function highlightSource(citation) {
  // Find chunk by citation and scroll to it
  const chunk = notebookState.chunks.find(c => c.citation === citation);
  if (chunk) {
    const item = $(`[data-source-id="${chunk.id}"]`);
    if (item) {
      item.scrollIntoView({ behavior: 'smooth', block: 'center' });
      item.classList.add('active');
      notebookState.selectedSourceIds.add(chunk.id);
      setTimeout(() => item.classList.remove('active'), 2000);
    }
  }
}

function renderPreview(slides) {
  const container = $('#notebook-preview-deck');
  const countEl = $('#notebook-preview-count');

  if (!slides?.length) {
    container.innerHTML = '<div class="notebook-preview-empty">No slides yet. Click "Build Slides" or start chatting.</div>';
    countEl.textContent = '0 slides';
    return;
  }

  countEl.textContent = `${slides.length} slides`;

  container.innerHTML = slides.map((slide, i) => `
    <div class="notebook-preview-slide" data-index="${i}">
      <div class="notebook-preview-slide-head">
        <span class="notebook-preview-slide-num">${i + 1}</span>
        <span class="notebook-preview-slide-title">${escapeHtml(slide.title || 'Untitled')}</span>
        <span class="notebook-preview-slide-tag ${slide.type}">${slide.type}</span>
        <span class="notebook-preview-slide-layout">${slide.layout}</span>
      </div>
      ${slide.worksheetCode ? `<div class="notebook-preview-slide-tag activity">${slide.worksheetCode}</div>` : ''}
      ${slide.bullets?.length ? `
        <div class="notebook-preview-slide-bullets">
          <ul>${slide.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
        </div>
      ` : ''}
    </div>
  `).join('');
}

function updateButtonStates(busy) {
  $$('#notebook-chat .notebook-chat-btn').forEach(btn => {
    const isExportOrApply = btn.id === 'notebook-btn-export' || btn.id === 'notebook-btn-apply';
    btn.disabled = busy || isExportOrApply;

    // Spinner on Build/Modify/Audio buttons when busy
    if (busy && (btn.id === 'notebook-btn-build' || btn.id === 'notebook-btn-modify' || btn.id === 'notebook-btn-audio')) {
      if (!btn.dataset.originalText) btn.dataset.originalText = btn.textContent;
      btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span> ' + btn.dataset.originalText;
    } else if (!busy && btn.dataset.originalText) {
      btn.textContent = btn.dataset.originalText;
      delete btn.dataset.originalText;
    }
  });
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}