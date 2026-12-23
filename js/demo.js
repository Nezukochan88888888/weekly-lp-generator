/**
 * Demo plans. They are AI-shaped payloads (same shape Gemini returns) so
 * loading them exercises the real normalizer, and they double as fixtures
 * for the node tests. No API key needed.
 */
export const DEMOS = {
  'ilaw-weekly': {
    template: 'ilaw',
    schedule: 'weekly',
    meta: {
      template: 'ilaw',
      templateName: 'ILAW',
      schedule: 'weekly',
      gradeLevel: '4',
      gradeLabel: 'Grade 4',
      trackStrand: '',
      subject: 'Araling Panlipunan',
      language: 'English',
      quarter: 'Term 1',
      week: 'Week 3 · Aug 12–16',
      schoolYear: '2026–2027',
      region: 'Region VII',
      division: 'Cebu Province',
      school: 'Mabolo Elementary School',
      teacher: 'Juan Dela Cruz',
      teacherPosition: 'Teacher II',
      section: 'Sampaguita',
      checkedBy: 'Maria Santos',
      checkedByPosition: 'Master Teacher I',
      notedBy: 'Pedro Reyes',
      notedByPosition: 'School Principal II',
      topic: 'Relatibong Lokasyon ng Pilipinas',
      competency: 'AP4AAB-Ic-2',
      context: '45 learners, chalk-and-board only, no projector, mixed reading levels',
      subtopics: '',
    },
    ai: {
      intentions: [
        'This week helps learners find the Philippines on a map using its neighbors and surrounding waters, and understand why location matters for climate and daily life. By Friday, learners should be able to show the country\u2019s relative location and explain one way it affects their community.',
      ],
      competency: [
        'AP4AAB-Ic-2: Natutukoy ang relatibong lokasyon ng Pilipinas kaugnay ng mga karatig na bansa at katawan ng tubig gamit ang mapa.',
      ],
      performanceStandard: [
        'The learners can use a simple map to show the relative location of the Philippines and describe how location affects climate, resources, and daily life.',
      ],
      contentStandard: [
        'The learners demonstrate understanding of the location of the Philippines in relation to its neighbors and surrounding bodies of water, and how these shape the country\u2019s climate and way of life.',
      ],
      dayCompetencies: [
        ['Explain what relatibong lokasyon means.'],
        ['Identify the country\u2019s neighbors to the north and west.'],
        ['Identify the bodies of water around the Philippines.'],
        ['Relate location to climate and livelihood.'],
        ['Demonstrate mastery of relative location.'],
      ],
      objectives: [
        ['Define relatibong lokasyon in their own words.', 'Point to the Philippines on a wall map.'],
        ['Name two neighbors to the north.', 'Use compass directions correctly.'],
        ['Name the sea east of the Philippines.', 'Match bodies of water with their positions.'],
        ['Give one example of how location affects weather.', 'Give one example of how location affects livelihood.'],
        ['Label a simple map correctly.', 'Answer the formative quiz.'],
      ],
      sessionTopic: [
        'Saan Ako? (Relative Location)',
        'Mga Kapitbahay sa Hilaga at Kanluran',
        'Tubig sa Paligid',
        'Bakit Mahalaga ang Lokasyon?',
        'Assessment at Remediation',
      ],
      context: [
        'Learners can read a simple map but often confuse east and west. The class is lively during games and hesitates at map work, so the week uses board sketches, pair drills, and improvised cut-outs. Reading levels are mixed; key terms are posted with pictures and translated once into Cebuano.',
      ],
      experience: [
        'A. Preliminary: prayer, attendance, and a quick review of the compass rose.\nB. Motivation: "Where am I?" \u2014 a learner places a star on the board map.\nC. Define relatibong lokasyon using the tai-chi map.\nD. Pair work: label Taiwan, Malaysia, Vietnam, and Palau with direction arrows.\nE. Exit ticket: one sentence about what they found.',
        'A. Review Monday\u2019s directions game.\nB. Show the northern neighbors: Taiwan and China.\nC. Guided practice: learners trace the route from Manila to Taiwan on the map.\nD. Group task: draw the northern part of the map on manila paper.\nE. Wrap-up: three learners report their group\u2019s output.\nF. Worksheet WS-1: label the northern neighbors.',
        'A. Motivation: "What sea is near our town?"\nB. Identify the Philippine Sea (east), South China Sea (west), Sulu Sea (southwest), and Celebes Sea (south).\nC. Board drill: color the waters with blue chalk.\nD. Pair quiz: "Which body of water is west of us?"\nE. Exit ticket: name one sea and its direction.\nF. Worksheet WS-2: color and label the seas.',
        'A. Review the map from Wednesday.\nB. Discuss how being near the equator affects climate.\nC. Connect to livelihood: fishing, typhoons, trading with neighbors.\nD. Group task: list one benefit and one challenge of the country\u2019s location.\nE. Share-out and teacher synthesis.\nF. Worksheet WS-3: benefits and challenges.',
        'A. Warm-up: five-minute map recall.\nB. Formative assessment: label a blank map (neighbors, seas, directions).\nC. Check answers together.\nD. Remediation: small group with those who missed two or more.\nE. Reflection and next-week preview.\nF. Worksheet WS-4: weekly check.',
      ],
      resources: [
        ['Wall map of Asia', 'Chalkboard sketch', 'Compass rose chart'],
        ['Wall map', 'Manila paper', 'Markers or crayons'],
        ['Philippine map', 'Blue chalk', 'Printed outline map'],
        ['Map', 'Picture cards of fishing and farming', 'Manila paper'],
        ['Blank map worksheet', 'Quiz sheets', 'Answer key'],
      ],
      integration: [
        'Map work integrates with Mathematics (directions and coordinates) and Science (climate). Fishermen\u2019s stories from the community give a local, real-life context.',
      ],
      assessment: [
        'Quick check: draw and label two neighbors and one body of water. Expected answer: Taiwan/China to the north, Malaysia to the south, Philippine Sea to the east.',
        'Pair quiz: "Which direction is Vietnam from the Philippines?" Expected answer: west. Accommodation: learners may point on the map instead of speaking.',
        'Board drill check: learners color the correct sea. Expected answer: Philippine Sea east, South China Sea west.',
        'One-minute essay: "One way our location helps us is ___; one way it challenges us is ___." Expected: fishing/shelter vs typhoons.',
        'Formative quiz (5 items) plus map labeling. Learners who miss two or more join the small-group remediation.',
      ],
      extendedLearning: [
        'Ask the family: "What sea is near our barangay?" Draw a simple map of the way home.',
        'With parents, look at a Philippine map and find two countries north of the Philippines.',
        'List three things in the house that come from other countries.',
        'Ask an elder how typhoons affect fishing or farming.',
        'Teach a younger sibling the four directions using your hands.',
      ],
      reflection: [
        'Prompt: Did the board map help learners find the Philippines faster than last week? Look for learners who can name both a neighbor and a direction.',
        'Prompt: Who still confuses east and west? Plan a two-minute drill for Tuesday.',
        'Prompt: Did the blue-chalk drill make the seas easier to remember? Note which learners joined confidently.',
        'Prompt: Were learners able to connect location to livelihood? Use a local fisher\u2019s example next time.',
        'Prompt: How many learners mastered the map check? List names for remediation (do not write them on the board).',
      ],
      quiz: [
        {
          question: 'Which country is north of the Philippines?',
          choices: ['Taiwan', 'Malaysia', 'Indonesia', 'Palau'],
          answer: 'Taiwan',
          explanation: 'Taiwan lies to the north of the Philippines across the Bashi Channel.',
        },
        {
          question: 'Which body of water is east of the Philippines?',
          choices: ['South China Sea', 'Philippine Sea', 'Sulu Sea', 'Celebes Sea'],
          answer: 'Philippine Sea',
          explanation: 'The Philippine Sea lies to the east of the archipelago.',
        },
        {
          question: 'What does relatibong lokasyon mean?',
          choices: [
            'The exact address of a place',
            'Where a place is compared with other places',
            'The population of a place',
            'The history of a place',
          ],
          answer: 'Where a place is compared with other places',
          explanation: 'Relative location describes a place using its neighbors, waters, and directions.',
        },
        {
          question: 'Why is the location of the Philippines important for climate?',
          choices: [
            'It is near the equator, so it is warm.',
            'It is near the North Pole, so it is cold.',
            'It has no neighbors.',
            'It is far from the ocean.',
          ],
          answer: 'It is near the equator, so it is warm.',
          explanation: 'Being near the equator gives the country a warm, tropical climate.',
        },
        {
          question: 'Which sea is west of the Philippines?',
          choices: ['Philippine Sea', 'South China Sea', 'Celebes Sea', 'Pacific Ocean'],
          answer: 'South China Sea',
          explanation: 'The South China Sea is to the west of the Philippines.',
        },
      ],
      declaration:
        'This lesson plan was developed with the assistance of Artificial Intelligence (AI) tools to support the organization of ideas, content creation, and instructional planning. All materials were carefully reviewed, modified, and validated by the teacher to ensure accuracy, appropriateness, and alignment with the learning competencies and the needs of the learners.',
    },
    kit: {
      slides: [
        {
          day: 'Monday',
          type: 'content',
          layout: 'big-idea',
          title: 'Where in the world are we?',
          bullets: ['This week: locate the Philippines using neighbors, waters and directions'],
          notes:
            'Opening hook: show a blank map and ask, "If you were sailing to the Philippines, what would you look for?" Collect guesses, then promise the answer by Friday. Keep this slide up while settling the class.',
          worksheetCode: '',
          image: 'globe',
        },
        {
          day: 'Monday',
          type: 'divider',
          title: 'Saan Ako? Relative Location',
          bullets: [],
          notes:
            'Opening routine: prayer, attendance, compass rose review. Tell learners the goal for the week: find the Philippines using its neighbors and waters. Keep this slide up while settling the class.',
          worksheetCode: '',
        },
        {
          day: 'Monday',
          type: 'content',
          layout: 'vocabulary',
          title: 'Words we will use',
          bullets: [
            'Relative location: where a place is compared to others',
            'Neighbor: a country or place nearby',
            'Direction: north, south, east, west',
            'Map: a drawing of a place from above',
          ],
          notes:
            'Script: "Saan ang Pilipinas?" Accept answers. Explain that we can describe location using what is around it. Ask: what countries have you heard of? Guide them to say Taiwan, China, Malaysia. No worksheet today - diagnostic only.',
          worksheetCode: '',
          image: 'globe',
        },
        {
          day: 'Tuesday',
          type: 'divider',
          title: 'Neighbors to the North',
          bullets: [],
          notes: 'Transition: "Yesterday we located ourselves. Today we look north."',
          worksheetCode: '',
        },
        {
          day: 'Tuesday',
          type: 'content',
          title: 'Our Northern Neighbors',
          bullets: ['Taiwan is north of us', 'China is farther to the north-west'],
          notes:
            'Script: trace the route from Manila to Taiwan. Guide question: "If you sail straight up from the Philippines, which country will you reach?" Answer: Taiwan. Then distribute WS-1 and read the directions aloud.',
          worksheetCode: 'WS-1',
        },
        {
          day: 'Wednesday',
          type: 'divider',
          title: 'Water Around Us',
          bullets: [],
          notes: 'Transition: "We have looked at land. Now look at the blue." Point to the sea on the wall map.',
          worksheetCode: '',
        },
        {
          day: 'Wednesday',
          type: 'content',
          title: 'Seas Around the Philippines',
          bullets: ['Philippine Sea: east', 'South China Sea: west', 'Sulu Sea: southwest', 'Celebes Sea: south'],
          notes:
            'Script: color the waters on the board one by one. Guide question: "Which sea touches our town?" (Answers vary by locality.) Expected answers for WS-2: 1. Philippine Sea; 3. Celebes Sea.',
          worksheetCode: 'WS-2',
        },
        {
          day: 'Thursday',
          type: 'divider',
          title: 'Why Location Matters',
          bullets: [],
          notes: 'Transition: "Why should we care where we are?" Invite guesses before showing.',
          worksheetCode: '',
        },
        {
          day: 'Thursday',
          type: 'content',
          title: 'Benefits and Challenges',
          bullets: ['Fishing and trade with neighbors', 'Typhoons and storms', 'Warm climate near the equator'],
          notes:
            'Script: connect to livelihood. Ask a learner who has a fisher parent to share (only if they volunteer). WS-3 answers vary - look for a clear benefit and a clear challenge.',
          worksheetCode: 'WS-3',
        },
        {
          day: 'Friday',
          type: 'divider',
          title: 'Check and Reflect',
          bullets: [],
          notes: 'Transition: "Today we check what we learned this week." Remind learners to work quietly for 10 minutes.',
          worksheetCode: '',
        },
        {
          day: 'Friday',
          type: 'content',
          title: 'Weekly Check',
          bullets: ['Answer WS-4', 'Check together', 'Reflect on the week'],
          notes:
            'Answer key for WS-4: 1. False; 2. East; 3. It gives a warm climate; 4. Taiwan, Malaysia (any two correct); 5. Any correctly labeled sea. Remediate learners who miss two or more, then preview next week.',
          worksheetCode: 'WS-4',
        },
        {
          day: 'Friday',
          type: 'content',
          layout: 'comparison',
          title: 'Land and water',
          bullets: [
            'Land: Taiwan is north; China is north-west',
            'Water: Philippine Sea east; South China Sea west',
          ],
          notes:
            'Ask learners to sort the week\'s examples into two columns: land neighbors and waters. Guide question: "Which one would a fisherman use more?" Accept reasoned answers. This sets up the recap.',
          worksheetCode: '',
          image: '',
        },
        {
          day: 'Friday',
          type: 'content',
          layout: 'recap',
          title: 'What we learned this week',
          bullets: [
            'Relative location compares where a place is',
            'Taiwan is north; China is north-west',
            'Philippine Sea east, South China Sea west',
            'Location shapes climate and livelihood',
          ],
          notes:
            'Close the loop on the opening question: "Now, what would you look for if you sailed to the Philippines?" Call on three learners to say one thing they will remember. Preview next week in one sentence.',
          worksheetCode: '',
          image: '',
        },
      ],
      worksheets: [
        {
          code: 'WS-1',
          title: 'Northern Neighbors',
          directions: 'Use the map to answer. Write your answer on the line.',
          items: [
            '1. Which country is directly north of the Philippines? ______________',
            '2. Which direction is Vietnam from the Philippines? ______________',
            '3. Draw an arrow showing north on the map.',
          ],
          answerKey: ['Taiwan', 'West', 'Arrow pointing up (north)'],
        },
        {
          code: 'WS-2',
          title: 'Water Around Us',
          directions: 'Use the map. Answer and color.',
          items: [
            '1. Name the sea east of the Philippines. ______________',
            '2. Color the South China Sea blue and label it.',
            '3. Which sea is south of us? ______________',
          ],
          answerKey: ['Philippine Sea', 'Blue area west of the map, labeled South China Sea', 'Celebes Sea'],
        },
        {
          code: 'WS-3',
          title: 'Why Location Matters',
          directions: 'Answer in complete sentences.',
          items: [
            '1. Write one benefit of living near the sea. ______________',
            '2. Write one challenge of our location. ______________',
            '3. How do fishermen use the sea? ______________',
          ],
          answerKey: [
            'Answers vary: food, trade, fishing',
            'Answers vary: typhoons, storms',
            'They catch fish and travel to markets',
          ],
        },
        {
          code: 'WS-4',
          title: 'Weekly Check',
          directions: 'Answer each item. Work quietly for 10 minutes.',
          items: [
            '1. True or False: Taiwan is south of the Philippines. ______________',
            '2. Fill in: The Philippine Sea is to the ______________ of the Philippines.',
            '3. Why is being near the equator important? ______________',
            '4. Name two neighbors of the Philippines. ______________',
            '5. Draw and label one sea around us.',
          ],
          answerKey: [
            'False',
            'East',
            'It gives a warm climate',
            'Taiwan, Malaysia (any two correct)',
            'Any correctly labeled sea',
          ],
        },
      ],
    },
  },

  '4as-daily': {
    template: '4as',
    schedule: 'daily',
    meta: {
      template: '4as',
      templateName: '4As',
      schedule: 'daily',
      gradeLevel: '8',
      gradeLabel: 'Grade 8',
      trackStrand: '',
      subject: 'Science',
      language: 'English',
      quarter: 'Term 2',
      week: 'Week 5 · Sep 8',
      schoolYear: '2026–2027',
      region: 'Region VII',
      division: 'Cebu Province',
      school: 'Mabolo National High School',
      teacher: 'Juan Dela Cruz',
      teacherPosition: 'Teacher II',
      section: 'Rizal',
      checkedBy: 'Maria Santos',
      checkedByPosition: 'Master Teacher I',
      notedBy: 'Pedro Reyes',
      notedByPosition: 'School Principal II',
      topic: 'Parts and Functions of the Digestive System',
      competency: 'S8LT-IVa-13',
      context: '48 learners, no laboratory equipment, one shared textbook per pair',
      subtopics: '',
    },
    ai: {
      objectives: [
        'Identify the main parts of the digestive system.',
        'Describe the function of each part.',
        'Trace the path of food through the digestive tract.',
        'Explain why digestion is important.',
      ],
      subjectMatter: [
        'Topic: Parts and functions of the digestive system.\nReferences: Science 8 Learner\u2019s Material, pp. 120–126.\nMaterials: chart, manila paper, markers, bread and banana as models.',
      ],
      activity: [
        'Group task (5 minutes): each group receives a set of labeled strips with the organs of the digestive system. Arrange them in the order food travels. Write your arrangement on manila paper. Expected output: a sequence from mouth to anus.',
      ],
      analysis: [
        '1. What happens to bread when you chew it? Why does it become smaller?\n2. Where do you think the food goes after you swallow? \n3. Which organ do you think absorbs the nutrients? Why?\n4. Why do we need teeth and saliva before swallowing?\n5. What might happen if one part of the digestive system is removed?',
      ],
      abstraction: [
        'Digestion starts in the mouth: teeth grind food and saliva begins breaking down starch. The food goes down the esophagus to the stomach, where acids and muscles mix it. In the small intestine, nutrients are absorbed into the blood. The large intestine absorbs water, and the anus removes waste. Each part has a specific job, and they work as one system.',
      ],
      application: [
        'Individual task: draw the digestive tract on a clean sheet and label five parts. Next to each label, write one function and one healthy habit that protects it (e.g., chew slowly, drink water, eat fiber). Expected output: a labeled diagram with functions and habits. The teacher checks three learners per group.',
      ],
      assessment: [
        '1. Which organ absorbs most nutrients? (small intestine)\n2. What is the role of saliva? (begins breaking down food)\n3. Trace the path of food: mouth → ___ → stomach → ___ → large intestine. (esophagus, small intestine)\n4. Why is the stomach acidic? (breaks down food, kills germs)\n5. Name one healthy habit that protects digestion. (eat fiber, chew well)',
      ],
      assignment: [
        'Interview one family member: what food do they eat when their stomach hurts? Write two sentences and bring a drawing of the digestive system next meeting.',
      ],
      quiz: [
        {
          question: 'Which organ absorbs most nutrients from food?',
          choices: ['Stomach', 'Small intestine', 'Large intestine', 'Esophagus'],
          answer: 'Small intestine',
          explanation: 'The small intestine is where most nutrients are absorbed into the blood.',
        },
        {
          question: 'What is the main role of the teeth in digestion?',
          choices: ['Absorb water', 'Grind food into smaller pieces', 'Produce acid', 'Store waste'],
          answer: 'Grind food into smaller pieces',
          explanation: 'Chewing increases surface area so enzymes can act faster.',
        },
        {
          question: 'Where does food go after the mouth?',
          choices: ['Stomach', 'Esophagus', 'Large intestine', 'Anus'],
          answer: 'Esophagus',
          explanation: 'The esophagus moves food from the throat to the stomach.',
        },
        {
          question: 'What does the large intestine absorb?',
          choices: ['Protein', 'Water', 'Starch', 'Vitamins only'],
          answer: 'Water',
          explanation: 'The large intestine absorbs water and forms waste for removal.',
        },
        {
          question: 'Why should you chew food well?',
          choices: [
            'It looks better.',
            'It helps enzymes break food down and prevents choking.',
            'It makes food taste sour.',
            'It stops digestion.',
          ],
          answer: 'It helps enzymes break food down and prevents choking.',
          explanation: 'Smaller pieces are easier to swallow and to digest.',
        },
      ],
      declaration:
        'This lesson plan was developed with the assistance of Artificial Intelligence (AI) tools to support the organization of ideas, content creation, and instructional planning. All materials were carefully reviewed, modified, and validated by the teacher to ensure accuracy, appropriateness, and alignment with the learning competencies and the needs of the learners.',
    },
  },
};
