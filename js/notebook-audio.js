/**
 * Notebook Audio Overview: generates a podcast-style audio summary
 * using Web Speech API (free, local) or AI TTS via provider.
 */

export async function generateAudioOverview(plan, slides, provider, options = {}) {
  const script = buildAudioScript(plan, slides, options);
  const { useWebSpeech = true, voice = 'female', lang = 'en-US' } = options;

  if (useWebSpeech && 'speechSynthesis' in window) {
    return speakWithWebSpeech(script, { voice, lang });
  }

  // Fallback: use provider's TTS if available (not implemented in current providers)
  // Could integrate with ElevenLabs, OpenAI TTS, etc. in future
  throw new Error('Web Speech API not available and no TTS provider configured');
}

function buildAudioScript(plan, slides, options) {
  const meta = plan?.meta || {};
  const isWeekly = (plan?.days?.length || 1) > 1;
  const host1 = options.host1 || 'Alex';
  const host2 = options.host2 || 'Mara';

  const parts = [];

  // Intro
  parts.push({
    speaker: host1,
    text: `Welcome to Lesson Plan Audio Overview. I'm ${host1}.`,
  });
  parts.push({
    speaker: host2,
    text: `And I'm ${host2}. Today we're looking at ${meta.topic || 'a lesson'} for ${meta.gradeLabel} ${meta.subject}.`,
  });

  // Context
  if (meta.quarter) {
    parts.push({
      speaker: host1,
      text: `This is for ${meta.quarter}, ${meta.week || 'this week'}.`,
    });
  }

  // Competency
  if (meta.competency) {
    parts.push({
      speaker: host2,
      text: `The learning competency: ${meta.competency}`,
    });
  }

  // Objectives
  const objectives = findSection(plan, ['objectives', 'learningIntentions']);
  if (objectives) {
    parts.push({
      speaker: host1,
      text: `The objectives: ${summarize(objectives)}`,
    });
  }

  // Weekly arc
  if (isWeekly) {
    parts.push({
      speaker: host1,
      text: `It's a full week plan, Monday through Friday. Let's walk through the arc.`,
    });

    const dayLabels = plan.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    dayLabels.forEach((day, i) => {
      const daySections = getDaySummary(plan, i);
      parts.push({
        speaker: i % 2 === 0 ? host1 : host2,
        text: `${day}: ${daySections.focus}. ${daySections.activity}`,
      });
    });
  } else {
    // Single day
    const activities = findSection(plan, ['activities', 'learningExperiences']);
    if (activities) {
      parts.push({
        speaker: host2,
        text: `The main activity: ${summarize(activities)}`,
      });
    }
  }

  // Assessment
  const assessment = findSection(plan, ['assessment']);
  if (assessment) {
    parts.push({
      speaker: host1,
      text: `Assessment: ${summarize(assessment)}`,
    });
  }

  // Quiz
  if (plan.quiz?.enabled && plan.quiz.items?.length) {
    parts.push({
      speaker: host2,
      text: `There's a ${plan.quiz.items.length}-item formative quiz covering the week's objectives.`,
    });
  }

  // Worksheets
  const wsCodes = [...new Set(slides?.map(s => s.worksheetCode).filter(Boolean) || [])];
  if (wsCodes.length) {
    parts.push({
      speaker: host1,
      text: `Student worksheets: ${wsCodes.join(', ')}. Each has clear directions and an answer key.`,
    });
  }

  // Ways Forward / Reflection
  const waysForward = findSection(plan, ['waysForward', 'reflection', 'remediation']);
  if (waysForward) {
    parts.push({
      speaker: host2,
      text: `Ways forward: ${summarize(waysForward)}`,
    });
  }

  // Closing
  parts.push({
    speaker: host1,
    text: `That's the lesson kit. Teacher gets a full plan, synchronized slides with speaker notes, and ready-to-print worksheets.`,
  });
  parts.push({
    speaker: host2,
    text: `Everything aligns with DepEd MATATAG curriculum and DO 016 on AI declaration. Thanks for listening!`,
  });

  return parts;
}

function findSection(plan, ids) {
  for (const section of plan?.sections || []) {
    if (ids.includes(section.id)) {
      const vals = section.values.flatMap(v => Array.isArray(v) ? v : [v]).filter(Boolean);
      if (vals.length) return vals.join(' ');
    }
  }
  return '';
}

function summarize(text, maxLen = 180) {
  if (!text) return '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) + '…' : cleaned;
}

function getDaySummary(plan, dayIndex) {
  let focus = 'Key learning';
  let activity = 'Guided practice';

  for (const section of plan?.sections || []) {
    const value = section.perDay ? section.values[dayIndex] : section.values[0];
    if (!value) continue;
    const text = Array.isArray(value) ? value.join(' ') : String(value);
    if (['objectives', 'learningIntentions'].includes(section.id)) focus = text.slice(0, 100);
    if (['activities', 'learningExperiences'].includes(section.id)) activity = text.slice(0, 100);
  }
  return { focus, activity };
}

function speakWithWebSpeech(script, { voice, lang }) {
  return new Promise((resolve, reject) => {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();

    let selectedVoice = voices.find(v => v.lang.startsWith(lang.split('-')[0]) && (voice === 'female' ? v.name.includes('Female') || v.name.includes('Google') : true));
    if (!selectedVoice) selectedVoice = voices.find(v => v.lang.startsWith(lang.split('-')[0]));
    if (!selectedVoice) selectedVoice = voices[0];

    let currentIndex = 0;

    function speakNext() {
      if (currentIndex >= script.length) {
        resolve({ success: true, duration: 'estimated' });
        return;
      }

      const part = script[currentIndex];
      const utterance = new SpeechSynthesisUtterance(part.text);
      utterance.voice = selectedVoice;
      utterance.lang = lang;
      utterance.rate = 0.95;
      utterance.pitch = 1;
      utterance.volume = 1;

      utterance.onend = () => {
        currentIndex++;
        speakNext();
      };
      utterance.onerror = (e) => reject(e);

      synth.speak(utterance);
    }

    // Wait for voices to load
    if (voices.length === 0) {
      synth.onvoiceschanged = () => speakNext();
    } else {
      speakNext();
    }
  });
}

/**
 * Generate a script text for external TTS (ElevenLabs, etc.)
 */
export function generateAudioScriptText(plan, slides, options = {}) {
  const script = buildAudioScript(plan, slides, options);
  return script.map(p => `${p.speaker}: ${p.text}`).join('\n\n');
}