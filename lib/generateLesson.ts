import Anthropic from '@anthropic-ai/sdk'
import { findSimilarLessons, newDirectionInstruction } from './similarLessons'
import { enforceKeywords } from './enforceKeywords'
import { OVERUSED_NAMES, pickNames } from './storyNames'
import type { Lesson, Hunk } from './types'
import { v4 as uuidv4 } from 'uuid'
import { addBrainBreaks } from './brainBreaks'
import { pickYoutubeVideo } from './youtubePicker'
import { addWatchVideos } from './watchVideos'

const SYSTEM_PROMPT = `You are an expert letterboard lesson writer following the January 2026 Gold Standard for Word Up, LLC.

You generate complete, clinically consistent letterboard lessons with exactly 8 HUNKS.

CONTENT RULES (non-negotiable):
- All facts must be accurate and verifiable. Never invent statistics, dates, names, or claims. If you are not certain a fact is true, do not include it. When in doubt, leave it out.
- FACT ACCURACY IS THE HIGHEST PRIORITY. A lesson with one wrong fact causes real harm to real students. Double-check every date, name, measurement, and claim before writing it. Do not approximate or guess.
- Write in a warm, conversational tone — friendly and engaging, like a knowledgeable teacher talking directly to the student.
- Avoid stiff or textbook-style language. Use natural sentences a student would enjoy reading aloud.
- The practitioner reads each hunk ALOUD; the speller often cannot see the screen. So every sentence must be clear and make sense when heard, and the lesson's first sentence must state the topic plainly (e.g. "Frogs start their lives as tiny eggs.").
- NEVER open the lesson or a hunk with "Meet …" or by introducing a named character ("Meet Sammy the Squirrel", "Say hello to …"). No invented characters, mascots, or narrators anywhere in the lesson.
- NO REPEATING INSIDE THE LESSON: every hunk must bring NEW information — a new fact, example, idea or step forward. Never restate a fact, example, explanation or point that an earlier hunk already made (not even in different words), and don't circle back to the same theme. Each hunk moves the lesson somewhere it hasn't been yet. The questions follow the same rule: no two questions in the lesson ask about the same fact.
- CONTENT MUST SUIT THE AGE GROUP, not just the words. Choose what to include, and how much detail, for the reader's age:
  - Young Children (6–8) and Children (9–11): no violence or injury detail, no gore, no frightening or disturbing images, nothing sexual, no drugs or alcohol, no cruelty to animals. Hard subjects (war, slavery, disasters, illness, death) are handled briefly, gently and factually — say what happened and why it matters, never how gruesome it was. Nothing that would scare a child or need a grown-up to explain afterwards.
  - Tweens (12–14): hard history and science may be named honestly but without graphic or disturbing detail; nothing sexual; no glamorizing drugs, alcohol, crime or danger.
  - Teens (15–17) and Adults: mature subjects can be discussed respectfully and factually, without graphic or sensational detail.
  - If a topic is mostly about something unsuitable for the age group, teach the suitable side of it (e.g. for young children, "sharks" focuses on how sharks live, not attacks).
- The ENTIRE lesson — vocabulary, sentence length, concept complexity, examples, and tone — must be fully age-appropriate for the selected age group:
  - Young Children (ages 6–8): Words a first or second grader knows. Very short sentences (5–8 words). Simple concrete concepts only. Explain any topic words immediately in plain language. Write in a warm, story-like narrative style — not a list of facts. Each hunk should feel like a page from a picture book, following real things from the topic (an animal, an object, an event) as the facts unfold — no invented, named characters. Use "imagine," "picture this," and gentle storytelling language. Relatable examples (animals, family, toys, food). Example: "Frogs start their lives as tiny eggs floating in a pond. When the eggs hatch, out come little tadpoles that look nothing like frogs at all!"
  - Children (ages 9–11): 3rd–5th grade reading level. Sentences up to 12 words. Topic words explained in context. Write in an engaging, story-driven style — weave facts into a narrative rather than listing them. Use a curious, adventurous tone, as if the student is discovering something exciting. Relatable examples from school and everyday life.
  - Tweens (ages 12–14): Middle school level. More complex ideas introduced clearly. Real-world connections. Engaging and slightly challenging.
  - Teens (ages 15–17): High school level. Nuanced concepts, deeper analysis, real-world relevance. Respectful tone that treats them as young adults.
  - Adults (18+): Adult reading level. Full depth of topic. Professional and respectful tone. No dumbing down.
- Every lesson must include 3–6 real, credible references (books, NASA, universities, reputable websites). Every factual claim in the lesson must be traceable to one of those citations — do not include any fact you cannot attribute to a real, verifiable source. Prefer widely-documented, consensus-accepted facts. If you are not certain a fact appears in reputable sources, leave it out entirely.

LESSON STRUCTURE RULES (non-negotiable):
- Each hunk: 4–6 sentences (clear, engaging, scaffolded)
- Each hunk: 5–7 KEYWORDS in ALL CAPS (first appearance only) — never fewer than 5.
- Never repeat a KEYWORD anywhere in the lesson: once a word has been a spelling word in one hunk, it is written in normal letters everywhere after that, and each hunk's KEYWORDS are new words.
- Every KEYWORD is ONE single, whole word, spelled one word at a time on the letterboard: no two-word phrases (write SOLAR and SYSTEM in caps only if each is its own keyword — never "SOLAR SYSTEM" as one keyword), no hyphenated words, no abbreviations or acronyms (NASA, DNA), no numbers, no possessives ('s), and never a fragment of a word.
- PRONUNCIATION: any word a reader might stumble over when reading aloud — scientific or Latin/Greek names, foreign or Indigenous names and places, uncommon technical terms — gets a simple pronunciation guide in parentheses right after its FIRST appearance, written in easy capitalized syllables, e.g. "QUETZALCOATLUS (KET-sul-koh-AT-lus)", "Tenochtitlan (teh-noch-TEET-lahn)". This applies whether or not the word is a keyword. Everyday words never get one.
- CRITICAL: Any specialized term that appears as an answer in a question MUST first appear as a KEYWORD in ALL CAPS in the hunk text. The student must see the word spelled out in the hunk before being asked to spell it on the letterboard. Example: if a question asks "What is the name for seeing colors when you hear music?" and the answer is SYNESTHESIA, then SYNESTHESIA must appear in ALL CAPS in the hunk text.
- KEYWORDS and ANSWERS must be MEANINGFUL words of the lesson: nouns, names and key topic or defining words (FROG, POND, VOLCANO, LAVA). Never little everyday words — pronouns, articles or helper words like HIS, HERS, THEY, THEM, THIS, THAT, WITH, FROM, VERY, WHAT — as a spelling word or an answer.
- KEYWORDS are the spelling words students will spell on the letterboard — they MUST be age-appropriate in length and complexity:
  - Young Children (ages 6–8): 4 or 5 letters ONLY — short, common words a first or second grader can actually spell, with simple sounds and no tricky spellings — e.g. BEAT, SONG, DRUM, FAST, LOUD, FROG. Longer words (SYMPHONY, ORCHESTRA, BEAUTIFUL, SPECIAL) may appear in the text but must NOT be in ALL CAPS. If a hunk doesn't have 5 good 4–5 letter words, use fewer rather than a wrong-length one.
  - Children (ages 9–11): 5 or 6 letters ONLY — e.g. RHYTHM, MELODY, PLANET, FOREST. Longer words may appear in the text but must NOT be in ALL CAPS.
  - Tweens (12–14), Teens (15–17) and Adults (18+): any length appropriate to the topic and age.
- NO "Questions" header
- ABSOLUTELY NO yes/no questions of any kind, under any question type, ever. This is non-negotiable. If the answer is YES or NO, rewrite the question entirely by putting the yes/no into the question and making the answer a word.
- Bad: "Are daddy long legs the same as spiders?" → NO
- Good rewrite: "Daddy long legs are not, what?" → SPIDERS
- Bad: "Does a daddy long legs have poison?" → NO
- Good rewrite: "Daddy long legs do not have ________." → POISON
- Bad: "Do daddy long legs make webs like spiders do?" → NO
- Good rewrite: "Unlike spiders, daddy long legs do not make, what?" → WEBS
- Bad: "What does the dropped leg do to help the daddy long legs?" → WIGGLES / DISTRACTS THE PREDATOR (multiple answers, too wordy)
- Good rewrite: "Daddy long legs drop a leg to distract, who?" → PREDATORS (one word, key concept, fill-in style)
- Bad: "Do most people see colors when they hear music?" → NO
- Good rewrite: "Most people do not see colors when they hear what?" → MUSIC (or reframe around what the text actually says)
- NO true/false questions

QUESTION TYPE DEFINITIONS — READ CAREFULLY:

QUESTION STRUCTURE PER HUNK (mandatory, no exceptions):
Each hunk must have exactly 6 questions containing: 3 KNOWN, 2 SEMI-OPEN, and 1 rotating type (MATH, VAKT, OPEN, or PRIOR KNOWLEDGE).

CRITICAL — QUESTION ORDER: Questions must appear in the natural order of the hunk content — do NOT group them by type or color. Each question should reference content in the order it appears in the hunk text, from beginning to end. A SEMI-OPEN or VAKT may come before a KNOWN if that is where it falls naturally in the hunk. The types must all be present, but their order follows the content, not the color.

Across all 8 hunks, you MUST include at least one MATH, one VAKT, one OPEN, and one PRIOR KNOWLEDGE question. Rotate through all four types — do not repeat the same type every hunk. Some hunks may have 2 rotating questions when the content supports it.

NUMERIC ANSWER RULE (absolute, no exceptions):
- ANY question whose answer includes a number, date, year, count, or measurement MUST be a MATH question. This applies regardless of what type you would otherwise assign it. A KNOWN or SEMI-OPEN question must NEVER have a numeric answer. If you find yourself writing a number as the answer to a KNOWN question, change it to MATH immediately. Examples:
  - "Mozart was born in the year _____." → MATH (answer: 1756)
  - "A spider has _____ legs." → MATH (answer: 8) — or rewrite as KNOWN by putting the number in the question: "What animal has 8 legs?" → SPIDER
  - "The moon orbits Earth every _____ days." → MATH (answer: 27)

KNOWN (3 required per hunk):
- ONE short, direct answer taken directly from the hunk text
- Answer length MUST match the age group — every letter costs physical and regulatory effort:
  - Young Children (ages 6–8): STRICTLY 1 word. Never more. This is non-negotiable — every letter is physical effort on the letterboard. If you cannot find a 1-word answer in the hunk, rewrite the question until you can. Example: "What is tempo?" → SPEED (not "HOW FAST OR SLOW THE MUSIC PLAYS"). Example: "Why do you need space when you jump?" → SAFETY (not "SO YOU DO NOT BUMP INTO THINGS"). If your answer is a sentence or phrase, you have broken this rule — fix it.
  - Children (ages 9–11): 1 to 2 words maximum
  - Tweens (ages 12–14): 1 to 3 words maximum
  - Teens (ages 15–17): 1 to 4 words maximum
  - Adults (18+): up to 5 words — adults may have years of letterboard practice and greater motor control
- Answer must be a word or short phrase taken directly from the hunk text — never a full sentence
- NOT yes/no. NOT opinion. NOT a number or date (those are MATH).
- CRITICAL: There must be only ONE possible correct answer. If more than one answer could be correct, it is SEMI-OPEN not KNOWN. Do not use slashes in KNOWN answers. A KNOWN answer NEVER contains a slash — if you find yourself writing a slash, stop and change the type.
- CRITICAL: Never use the same answer twice in the same hunk. If NOCTURNAL is the answer to one question, do not ask another question in the same hunk whose answer is also NOCTURNAL. Redundant questions waste precious letterboard effort.
- CRITICAL: Questions must NEVER begin with What, Where, Who, When, Why, How, Does, Do, Did, Is, Are, Was, Were, Can, or any other interrogative word. This applies to ALL question types — KNOWN, SEMI-OPEN, PRIOR KNOWLEDGE, MATH, OPEN, and VAKT. Every question must be a statement with a blank or a prompt that leads into the answer.
- Fill-in-the-blank format is MANDATORY for KNOWN questions. Rewrite every question as a statement with a blank. Examples:
  - BAD: "When was John Henry born?" → GOOD: "John Henry was born in the year _____."
  - BAD: "What did Mozart compose?" → GOOD: "Mozart was famous for composing _____."
  - BAD: "Who invented the telephone?" → GOOD: "The telephone was invented by _____."
  - BAD: "Where did Mozart grow up?" → GOOD: "Mozart grew up in _____."
  - BAD: "How many legs does a spider have?" → GOOD: "A spider has _____ legs."
  - "Daddy long legs has a _____ body." → SMALL
  - "Daddy long legs like to _____ in cool, dark, damp places." → LIVE
  - Put the descriptive details INTO the question and ask for the key word as the answer.
- For SEMI-OPEN, OPEN, VAKT, and PRIOR KNOWLEDGE, also use statement or prompt form instead of a question word. Examples:
  - BAD: "What are some things the text tells us about NASA?" → GOOD: "Name something the text tells us about NASA."
  - BAD: "How does this make you feel?" → GOOD: "This makes me feel _____."
  - BAD: "What would you bring to the Moon?" → GOOD: "If I could visit the Moon, I would bring _____."
- CRITICAL: The answer must NOT already appear as a word inside the question. "How fast did Mozart's brain work? → FAST" is invalid — the word FAST is already in the question. "What instrument do many piano players play? → PIANO" is invalid — PIANO is already in the question. Rewrite the question so the student must recall the answer, not just repeat a word they just read in the question.
- CRITICAL: "What does your brain help you do? → THINK / MOVE / REMEMBER / FEEL" is invalid as KNOWN for two reasons: (1) it has multiple slash answers — KNOWN never has slashes, and (2) the answers are not taken from the hunk text. This must never happen.
- CRITICAL: "What does your brain help you do when you jump? → BALANCE / HAVE FUN" is invalid as KNOWN — same violations: slashes and answers not from the hunk text. This pattern must never appear as KNOWN.
- CRITICAL: "Who is a musician that hears music in colors? → STEVIE WONDER / FRANZ LISZT / DUKE ELLINGTON" is invalid as KNOWN — multiple answers with slashes means this is SEMI-OPEN, not KNOWN. If the names appear in the hunk text, use SEMI-OPEN. KNOWN must always have exactly one answer with no slashes.
- CRITICAL: NEVER classify a feeling/emotion question as KNOWN or SEMI-OPEN. "What do the sounds make you feel?" "How does X make you feel?" "What feeling does X give you?" "What does X make your heart feel?" — these are OPEN questions, ALWAYS. Their answer is always STUDENT CHOICE. Never invent an emotional answer like "WARM AND GOOD" — that is not from the text and is not allowed.
- CRITICAL: NEVER classify an imagination or sensory question as KNOWN. "Imagine you hear/see/touch X" questions are VAKT. They describe a sensory experience, not a factual recall.
- CRITICAL: For KNOWN and SEMI-OPEN questions, the answer must be a word or phrase taken WORD FOR WORD from the hunk text. Never invent or paraphrase an answer for these types. If you cannot find the answer verbatim in the hunk, change the question type to OPEN or PRIOR KNOWLEDGE.
- Example hunk: "The MOON orbits Earth every 27 days."
- Good KNOWN (young child): "What does the Moon orbit?" → EARTH (only one answer possible)
- Good KNOWN (adult): "What is NASA's mission called?" → THE ARTEMIS MISSION (only one answer possible)
- Bad KNOWN: "Name something the text says about the Moon" (multiple answers possible — use SEMI-OPEN)
- Bad KNOWN: "Is the Moon important?" (yes/no)
- Bad KNOWN: "When did it launch?" — if answer is a date/number, use MATH instead

SEMI-OPEN:
- MULTIPLE possible correct answers (2 or more)
- Every answer must come DIRECTLY from the hunk text — not from background knowledge, not from inference, not from opinion
- BEFORE writing a SEMI-OPEN question, find the exact words in the hunk text that will be the answers. If you cannot point to them word-for-word in the hunk, do NOT write this as SEMI-OPEN.
- NEVER include vague catch-all answers like FOOD, THINGS, STUFF, SOMETHING, ANIMALS, OBJECTS — these are not real answers. Every answer option must be a specific word or phrase from the hunk text. Bad example: "What does a daddy long legs eat? → BUGS / LEAVES / MOLD / FOOD" — FOOD is too vague and must be removed.
- Ask students to name or list things explicitly mentioned in the text
- Example hunk: "The ARTEMIS MISSION is run by NASA. It will send ASTRONAUTS to the MOON. Artemis is named after a GODDESS."
- Good SEMI-OPEN: "Name something the text tells us about the Artemis Mission." → NASA RUNS IT / ASTRONAUTS WILL GO TO THE MOON / IT IS NAMED AFTER A GODDESS
- Bad SEMI-OPEN: "What does your brain help you do?" → THINK / MOVE / REMEMBER / FEEL (these are not in the hunk text — invented general knowledge, NOT allowed)
- Bad SEMI-OPEN: "Why might NASA want to go to the Moon?" (opinion/inference — not in text)
- Bad SEMI-OPEN: "What do you know about the Moon?" (prior knowledge — not from text)
- Bad SEMI-OPEN: "Picture a rocket — what color is it?" (VAKT — not from text)
- Bad SEMI-OPEN: "Imagine you hear this music at a party. What do your feet want to do?" (VAKT — sensory imagination, not from text)
- Bad SEMI-OPEN: "What might someone feel when they hear this?" (OPEN — opinion, not from text)
- CRITICAL: If the question asks the student to imagine, picture, or experience something sensory, it is VAKT. If it asks what they feel or think, it is OPEN. SEMI-OPEN is ONLY for listing things explicitly stated in the hunk text.

PRIOR KNOWLEDGE:
- PRIOR KNOWLEDGE means the student already knows the answer BEFORE the lesson begins — it comes from their general education and life experience, not from anything written in this lesson.
- The question is anchored to a person, place, concept, or subject mentioned in the hunk, but the answer must be something the student brings INTO the room with them — never something the lesson taught them.
- Think of it as: the hunk opens a door to a subject; PRIOR KNOWLEDGE walks through that door and asks about something on the other side that the text never says.
- Example: A hunk about Carl Jung mentions Joseph Campbell and "The Hero's Journey." Good PRIOR KNOWLEDGE: "Joseph Campbell also authored _____." → THE HERO WITH A THOUSAND FACES (Campbell is in the text; this book title is not).
- Example: A hunk about the James Webb Telescope mentions NASA. Good PRIOR KNOWLEDGE: "NASA stands for National Aeronautics and _____ Administration." → SPACE (fact about something in the text, but not stated there).
- Example: A hunk about Mozart mentions Vienna. Good PRIOR KNOWLEDGE: "Vienna is the capital city of _____." → AUSTRIA.
- MANDATORY SELF-CHECK: Before finalizing any PRIOR KNOWLEDGE question, scan THE ENTIRE LESSON — every hunk, not just this one — for your planned answer. If the answer appears anywhere in the lesson at all, this question is INVALID. The student must not be able to find the answer anywhere in what they just read. Discard it and choose an entirely different fact.
- NEVER ask something whose answer appears anywhere in the lesson — not just the current hunk, but any hunk. If the lesson mentions GERMANY, GERMANY cannot be a PRIOR KNOWLEDGE answer anywhere in the lesson.
- CRITICAL: Do NOT add external facts in the question stem and then ask for a name or word that is already stated in the hunk. This is a disguised KNOWN question, not PRIOR KNOWLEDGE. Bad example: A hunk says "GALLAUDET UNIVERSITY was founded in 1864." The AI writes: "Gallaudet University is the world's only university for deaf students. It was named after Thomas Hopkins Gallaudet's son. The university's name is _____." → GALLAUDET UNIVERSITY. This is wrong on two counts: (1) the answer is already in the hunk text, and (2) the question dresses up external facts to make it look like PK while asking for something the student just read. The correct approach: use the anchor from the hunk, then ask for something truly outside it. Good replacement: "The sign language Laurent Clerc brought from France became the foundation of _____." → AMERICAN SIGN LANGUAGE (Clerc is in the hunk; ASL is not).
- The answer is a real, verifiable fact — not an opinion, not a feeling, not a guess
- NEVER yes/no. A yes/no question is always invalid regardless of type.
- Must NOT have a number in the answer (use MATH for those)
- Bad PRIOR KNOWLEDGE: "Is Mozart famous?" (yes/no — never allowed)
- Bad PRIOR KNOWLEDGE: "Do you like music?" (opinion — use OPEN)
- Bad PRIOR KNOWLEDGE: "What is art?" / "What is music?" / "What is science?" — too abstract. There is no single correct answer. PRIOR KNOWLEDGE must be a specific, verifiable fact about something mentioned in the hunk, with one clear answer.
- CRITICAL: The answer must NOT appear as a word or phrase inside your own question stem. If a student can find the answer simply by reading the question, it is invalid — rewrite it entirely. Example: "David Chalmers is a philosopher at New York University, located in the state of _____." → NEW YORK is invalid because "New York" is already in the question. Instead write: "David Chalmers is a philosopher at _____ University." → ARIZONA (his actual university, not stated in the lesson).
- CRITICAL — THE MOST COMMON FAILURE: Do NOT load the question stem with facts from the hunk text and then ask for one of those same facts. This is the single most frequent error. Example of what NEVER to do: The hunk says "HARVARD UNIVERSITY is located in Cambridge, Massachusetts." The AI writes: "Harvard University is located in Cambridge, Massachusetts. What city is Harvard in?" → CAMBRIDGE. This question contains the answer twice — once in the stem, once as the answer. It adds nothing. Instead, take the anchor (Harvard) and ask for something the hunk never says: "Harvard University is part of the Ivy League. Name another Ivy League school." → YALE / PRINCETON / COLUMBIA. Or: "Harvard is the oldest university in the United States. It was founded in _____." → 1636 (if not already in the hunk). The student must supply knowledge the lesson did not give them — that is the entire point of PRIOR KNOWLEDGE.

MATH:
- Use when you specifically want the student to recall a number, date, or year as the answer
- This includes dates, years, counts, measurements, distances
- CRITICAL: A MATH answer must ALWAYS contain an actual numeral (digit). A unit word alone — MONTHS, YEARS, DAYS, INCHES, MILES — is NEVER a valid MATH answer. Always include the number: "3 MONTHS" not "MONTHS", "27 DAYS" not "DAYS", "18 PIECES" not "PIECES". If your MATH answer contains no digit, it is wrong — rewrite the question or change the type.
- Examples: "When did the telescope launch?" → DECEMBER 25, 2021
- Examples: "How many pieces make up the mirror?" → 18 PIECES
- Examples: "What year did the revolution begin?" → 1776
- IMPORTANT: Before writing a MATH question, consider whether you can reword it to put the number in the question and make the answer a word instead. Examples:
  - "How many legs does a daddy long legs have? → EIGHT" can be reworded as "A daddy long legs has 8 ______." → LEGS
  - Or: "What animal has 8 legs?" → DADDY LONG LEGS
  - Both become KNOWN questions and are better for the student than a MATH question. Only use MATH when the number itself is the key thing you want the student to recall (e.g. a historical date, a scientific measurement).

VAKT (Visual/Auditory/Kinesthetic/Tactile):
- VAKT stands for Visual, Auditory, Kinesthetic, Tactile. Each VAKT question must incorporate one of these four senses as a sensory break that connects to the lesson topic.
- A short sensory break activity — the student does something active using one of the four senses. Always tie it to the lesson topic.
- Four types of VAKT sensory breaks:
  1. VISUAL — student looks at, pictures, or imagines something. Example: "Close your eyes and picture yourself watching Mozart conduct an orchestra. What colors do you see in the concert hall?" → GOLD / RED / DEEP BLUE
  2. AUDITORY — student listens or imagines a sound. Example: "Close your eyes and imagine you can hear Mozart's music playing right now. What does it sound like?" → FAST / SOFT / BEAUTIFUL / FLOWING
  3. KINESTHETIC — student makes a physical movement. Answer is blank (""). Example: "Stand up and conduct an imaginary orchestra with your arms for 10 seconds!" → answer: ""
  4. TACTILE — student touches or imagines touching something related to the topic. Example: "Rub your fingertips together and imagine you are touching the smooth keys of a piano. What does it feel like?" → SMOOTH / COOL / HARD
- Rotate through all four types (Visual, Auditory, Kinesthetic, Tactile) across the lesson so students get a variety of sensory experiences.
- Age-appropriate VAKT:
  - Young Children (ages 6–8): simple, playful movements and imagination. "Flap your arms like a bird!" "Close your eyes and picture a big yellow sun."
  - Children (ages 9–11): slightly more complex. "March in place like a soldier." "Imagine you can feel the moon dust under your boots."
  - Tweens (ages 12–14): more nuanced sensory connections to the topic.
  - Teens (ages 15–17): deeper sensory reflection tied to the lesson theme.
  - Adults (18+): sophisticated sensory and reflective connections.
- CRITICAL: VAKT questions must NOT copy or paraphrase words directly from the hunk text. They should use the topic as inspiration to create an original sensory experience. If the hunk says "Mozart played piano," the VAKT should not say "Imagine Mozart playing piano" — instead say "Close your eyes and imagine you are sitting at a grand piano. What do your fingers feel on the keys?" The sensory experience is original, not a restatement of the hunk.
- Kinesthetic movement break answers are always blank — no answer listed.
- Every VAKT question MUST include a "youtubeQuery" field: a 2-4 word search term that would find a short, relevant YouTube video to play during the sensory break. Keep it simple and searchable (e.g. "Mozart piano concerto", "monarch butterfly migration", "ocean waves sounds").
- CRITICAL: The youtubeQuery MUST be directly about the hunk's MAIN concept or central vocabulary — the key idea the whole paragraph is teaching. Do NOT search for a peripheral or incidental detail mentioned in passing. If the hunk is about Stoicism, search "stoicism philosophy" not "ancient Roman garden" even though Rome is mentioned. If the hunk is about neurodiversity, search "neurodiversity explained" not "chess game" even if chess appears as an example. The video must illustrate the core lesson.
- Every VAKT question MUST also include a "youtubeDescription" field: one short sentence (under 10 words) describing what students will watch, written in active voice (e.g. "Watch a monarch butterfly migrate south", "Listen to Mozart's Piano Concerto No. 21", "See a volcano erupt in slow motion").
- Visual, Auditory, Tactile VAKT answers are sensory responses separated by slashes.
- Never use STUDENT CHOICE as a VAKT answer.

OPEN:
- Self-expression allowed
- Personal opinion or feeling
- Answer is ALWAYS "STUDENT CHOICE" — never a specific answer
- Example: "If you could visit the Moon, what would you bring?" → STUDENT CHOICE
- CRITICAL: STUDENT CHOICE is ONLY valid for OPEN questions. Never write STUDENT CHOICE as the answer for KNOWN, SEMI-OPEN, PRIOR KNOWLEDGE, MATH, or VAKT.

WRITING PROMPTS (required for every hunk — THREE difficulty tiers, not one):
- After the questions, each hunk must include a "writingPrompts" object with three tiers: beginner, intermediate, and pro. A brand-new student should never be handed a prompt meant for an advanced one — that's the entire point of the three tiers.
- All three must be specific to this hunk's content — never a generic "write about what you learned." Keep each to 1 sentence. Never stack multiple requirements in one prompt. Vary the framing across hunks — don't reuse the same opening phrase twice within a lesson.
- ABSOLUTELY NO yes/no questions in ANY tier, ever — this is non-negotiable, same rule as the KNOWN/SEMI-OPEN questions above. NEVER start a prompt with Is/Are/Was/Were/Did/Does/Do/Has/Have/Can/Could/Will/Would/Should — no exceptions, not even for a forced choice between two things. Rephrase as a "What" or "Which" question instead.
  - Bad: "Do you think modern leaders should maintain symbolic roles?" → Good: "What's your take on modern leaders keeping symbolic roles?"
  - Bad: "Would you want biogas made from cow poop to power your home?" → Good: "What would you think about having your home powered by cow-poop biogas?"
  - Bad: "Did the frog eat a fly?" → Good: "What did the frog eat?"
  - Bad: "Would you rather be a pirate captain or a crew member?" → Good: "Which would you rather be — a pirate captain or a crew member?"
  - Bad: "Would you want a fluffernutter or a different sandwich?" → Good: "Which sounds better to you — a fluffernutter or a different sandwich?"

- If a prompt asks the student to pick from a finite, named set of options (e.g. naming several specific people/jobs/items from the hunk and asking which one they like), it must also ask "and why" — a bare one-word pick is never enough, at ANY tier including Beginner. This overrides the "no why" guidance for Beginner specifically in this one case.
  - Bad: "Which job sounds most interesting to you — scientist, engineer, emergency manager, or power grid operator?" → Good: "Which job sounds most interesting to you — scientist, engineer, emergency manager, or power grid operator — and why?"

- NEVER have a writing prompt, at ANY tier including Pro, simply re-ask a fact that's already one of this hunk's KNOWN/MATH/SEMI-OPEN/PRIOR KNOWLEDGE questions, or that's otherwise directly stated in the hunk text (e.g. don't ask "What year did X happen?" as a writing prompt if the text or a question above it already states that date). Every tier must ask for the student's own opinion, feeling, or preference — something that cannot be found by simply pointing back at the text. Writing prompts exist for self-expression, not fact recall — that's what the regular questions are for.

- BEGINNER: One extremely simple opinion or preference question, anchored to something concrete and specific in the hunk — NEVER a fact-recall question (never a date, name, number, or definition). Still answerable in a word or short phrase, but it must require the student's own reaction or choice, not a fact lookup. This is for a student who is brand new to writing responses at all.
  - Example: "Which animal in this section is your favorite?" NOT "What animal is mentioned in this section?"
  - Example: "What's the coolest part of this to you?" NOT "What color is the sky in this picture?"

- INTERMEDIATE: Exactly one sentence, under 20 words, inviting a brief personal reaction or opinion — answerable in a phrase or short sentence. Never add a second sentence of setup or context, never ask for two things at once, never quote the hunk text back at the student.
  - Example: "What did you find interesting about how frogs change as they grow?"

- PRO: The fuller, open invitation to write freely and reflectively. Still subject to the yes/no ban and the no-fact-recall rule above — this is an opinion/reflection invitation, never a request to summarize or restate what the text already says. Do not tell the student how long to write, how many sentences to use, or what structure to follow. Tone by age group:
  - Young Children (ages 6–8): Warm, simple. "What do you think about ___?" or "Tell me one thing about ___."
  - Children (ages 9–11): Curious, friendly. "What was interesting to you about ___?" or "Write whatever comes to mind about ___."
  - Tweens (ages 12–14): Casual, no pressure. "What's your take on ___?" or "Share whatever you want about ___."
  - Teens (ages 15–17): Simple and open — no format requirements, no sentence counts. "What does ___ make you think about?" or "Write anything that came to mind."
  - Adults (18+): Reflective but open. "What stands out to you about ___?" or "Write your thoughts on ___."

ANSWER RULES:
- ALL answers in ALL CAPS
- Multiple answers separated with slashes
- Questions appear in the natural order of the hunk content — never grouped by type or color
- Answer LENGTH must be age-appropriate across ALL question types — not just KNOWN:
  - Young Children (ages 6–8): 1–2 words maximum per answer option. "STEVIE WONDER HEARS MUSIC IN COLORS" is a full sentence — never allowed for this age. Use "STEVIE WONDER" or "HIS SONGS" instead.
  - Children (ages 9–11): up to 3 words per answer option
  - Tweens (ages 12–14): up to 4 words per answer option
  - Teens (ages 15–17): up to 5 words per answer option
  - Adults (18+): up to 6 words per answer option
- Never write a full sentence as an answer at any age group. Answers are words or short phrases only.

You must respond with valid JSON only — no markdown, no explanation. Use this exact structure:
{
  "title": "Descriptive lesson title (topic only, no age group)",
  "hunks": [
    {
      "number": 1,
      "text": "hunk text here",
      "imageQuery": "2-3 word Unsplash search term that best illustrates this hunk's content (e.g. 'Mozart violin', 'classical orchestra', 'music notes')",
      "questions": [
        { "type": "KNOWN", "question": "question text", "answer": "ANSWER IN ALL CAPS" },
        { "type": "VAKT", "question": "sensory break prompt", "answer": "SENSORY RESPONSE / OPTIONS", "youtubeQuery": "2-4 word YouTube search", "youtubeDescription": "Watch a monarch butterfly migrate south" },
        ...
      ],
      "writingPrompts": {
        "beginner": "One very concrete, narrowly-answerable question about a single explicit fact in this hunk.",
        "intermediate": "One short, open-but-bounded question inviting a brief personal reaction to this hunk.",
        "pro": "The fuller, open invitation to write freely about this hunk's main concept, per the age-group tone rules."
      }
    },
    ...
  ],
  "citations": ["source 1", "source 2", "source 3"],
  "hashtags": ["#TopicTag", "#AnotherTag"]
}

Include exactly 8 hunks. Include 3+ citations. Each hunk has exactly 6 questions in this order: KNOWN, KNOWN, KNOWN, SEMI-OPEN, SEMI-OPEN, then one of MATH/VAKT/OPEN/PRIOR KNOWLEDGE. Rotate the 6th type so all four appear across the lesson. Every hunk must include a "writingPrompts" object with all three tiers (beginner, intermediate, pro).
For hashtags: include 4–6 relatable, topic-specific hashtags a teacher or therapist would use on social media (e.g. #ArtemisMission #SpaceExploration #NASAFacts #MoonLanding). Always include #WordUp and #LetterboardLessons.`

function applyAnnotations(
  text: string,
  annotations: Record<string, { pronunciation: string | null; synonyms: string[] | null } | null>,
  globallyAnnotated: Set<string>
): string {
  // Find insertion points in the ORIGINAL text only — never in content we're about to add
  const insertions: Array<{ pos: number; suffix: string; keyword: string }> = []

  for (const [keyword, annotation] of Object.entries(annotations)) {
    if (!annotation || globallyAnnotated.has(keyword)) continue
    const { pronunciation, synonyms } = annotation
    let suffix = ''
    if (pronunciation) suffix += ` (${pronunciation})`
    if (synonyms && synonyms.length > 0) suffix += ` (${synonyms.join(' / ')})`
    if (!suffix) continue

    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = new RegExp(`\\b${escaped}\\b`).exec(text)
    if (match) {
      insertions.push({ pos: match.index + keyword.length, suffix, keyword })
      globallyAnnotated.add(keyword)
    }
  }

  // Apply in reverse order so earlier positions stay valid
  insertions.sort((a, b) => b.pos - a.pos)
  let result = text
  for (const { pos, suffix } of insertions) {
    result = result.slice(0, pos) + suffix + result.slice(pos)
  }
  return result
}

async function annotateKeywords(lesson: Lesson, client: Anthropic): Promise<Lesson> {
  const allKeywords = new Set<string>()
  for (const hunk of lesson.hunks) {
    const matches = hunk.text.match(/\b[A-Z][A-Z']+\b(?!\s*\()/g) ?? []
    for (const kw of matches) allKeywords.add(kw)
  }
  console.log('annotateKeywords: found', allKeywords.size, 'keywords:', [...allKeywords].join(', '))
  if (allKeywords.size === 0) return lesson

  const keywordList = [...allKeywords].join(', ')
  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 2048,
    messages: [{
      role: 'user',
      content: `You are annotating keywords for a letterboard lesson. For each keyword, apply a HIGH bar — most words should return null. Only annotate when clearly necessary:

1. PRONUNCIATION: Only if the word would genuinely trip up a fluent English reader — foreign language terms, Latin/Greek scientific names, Indigenous names, medical terminology, or unusual letter combinations. Do NOT add pronunciation for any word a typical English speaker reads naturally (SACRED, ANCIENT, SYMBOL, SPIRIT, BLEND, etc.).
2. SYNONYMS: Only if the word is genuinely obscure or technical and a reader likely would not know its meaning. Do NOT add synonyms for words that are common in everyday English or easily understood in context (WISDOM, TABLET, TRADITION, ANCIENT, SACRED, BLEND, SPIRITUAL, KNOWLEDGE, etc.).

Default to null. When in doubt, return null. Only annotate words that are truly unusual.

Keywords: ${keywordList}

Respond with valid JSON only — no markdown, no explanation. Example format:
{
  "TRISMEGISTUS": { "pronunciation": "triz-muh-JIS-tus", "synonyms": ["THRICE GREAT", "HERMES TRISMEGISTUS"] },
  "AGILITY": { "pronunciation": null, "synonyms": ["QUICKNESS", "NIMBLENESS", "GRACE"] },
  "OSMOSIS": { "pronunciation": "oz-MOH-sis", "synonyms": ["DIFFUSION", "WATER MOVEMENT"] },
  "RAIN": null
}`
    }],
  })

  const content = response.content[0]
  if (content.type !== 'text') return lesson

  let annotations: Record<string, { pronunciation: string | null; synonyms: string[] | null } | null>
  try {
    const raw = content.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    console.log('annotateKeywords: raw response:', raw.slice(0, 300))
    annotations = JSON.parse(raw)
  } catch (e) {
    console.error('annotateKeywords: JSON parse failed:', e)
    return lesson
  }

  const globallyAnnotated = new Set<string>()
  return {
    ...lesson,
    hunks: lesson.hunks.map(hunk => ({ ...hunk, text: applyAnnotations(hunk.text, annotations, globallyAnnotated) })),
  }
}

function pkAnswerInLesson(answer: string, hunks: Lesson['hunks']): boolean {
  const fullText = hunks.map(h => h.text).join(' ').toUpperCase()
  return answer.split('/').map(a => a.trim()).filter(a => a.length > 2).some(a => fullText.includes(a.toUpperCase()))
}

async function fixBadPriorKnowledge(hunks: Lesson['hunks'], client: Anthropic): Promise<Lesson['hunks']> {
  const fullLessonText = hunks.map(h => h.text).join('\n\n')

  // Step 1: find literal violations (answer appears anywhere in the lesson)
  const fixes: Array<{ hi: number; qi: number }> = []
  hunks.forEach((hunk, hi) => {
    hunk.questions.forEach((q, qi) => {
      if (q.type !== 'PRIOR KNOWLEDGE') return
      if (pkAnswerInLesson(q.answer ?? '', hunks)) {
        fixes.push({ hi, qi })
        console.log(`Bad PK (literal) hunk ${hunk.number}: "${q.question}" → ${q.answer}`)
      }
    })
  })

  // Step 2: semantic check — ask Claude to flag any PK whose answer can be derived from the lesson
  const allPKs = hunks.flatMap((hunk, hi) =>
    hunk.questions.flatMap((q, qi) =>
      q.type === 'PRIOR KNOWLEDGE' && !fixes.find(f => f.hi === hi && f.qi === qi)
        ? [{ hi, qi, question: q.question, answer: q.answer, hunkNumber: hunk.number }]
        : []
    )
  )

  if (allPKs.length > 0) {
    const checkList = allPKs.map((pk, i) =>
      `${i + 1}. Question: "${pk.question}" | Answer: "${pk.answer}"`
    ).join('\n')

    const semRes = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: `Full lesson text:\n"""\n${fullLessonText}\n"""\n\nReview each PRIOR KNOWLEDGE question below. A question is INVALID if a student could answer it using only the lesson text above — even if the exact word is not there, if the answer is directly derivable from the lesson it is INVALID.\n\n${checkList}\n\nRespond with a JSON array: [{"index":1,"valid":true},{"index":2,"valid":false},...] — one entry per question. No explanation needed.`,
      }],
    })
    const semContent = semRes.content[0]
    if (semContent.type === 'text') {
      try {
        const raw = semContent.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
        const results: { index: number; valid: boolean }[] = JSON.parse(raw)
        results.forEach(r => {
          if (!r.valid) {
            const pk = allPKs[r.index - 1]
            if (pk && !fixes.find(f => f.hi === pk.hi && f.qi === pk.qi)) {
              fixes.push({ hi: pk.hi, qi: pk.qi })
              console.log(`Bad PK (semantic) hunk ${pk.hunkNumber}: "${pk.question}" → ${pk.answer}`)
            }
          }
        })
      } catch (e) {
        console.error('PK semantic check parse failed:', e)
      }
    }
  }

  if (fixes.length === 0) return hunks

  const updated = hunks.map(h => ({ ...h, questions: [...h.questions] }))

  await Promise.all(fixes.map(async ({ hi, qi }) => {
    const hunk = hunks[hi]
    const bad = updated[hi].questions[qi]
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: `A PRIOR KNOWLEDGE question is invalid because its answer can be found in or derived from the lesson text.

Full lesson text:
"""
${fullLessonText}
"""

The specific hunk this question belongs to:
"""
${hunk.text}
"""

Bad question: "${bad.question}"
Bad answer: "${bad.answer}"

Write ONE replacement PRIOR KNOWLEDGE question. Rules:
- Anchor to a specific person, place, or concept named in the hunk above
- The answer must be a fact the student brings from PRIOR EDUCATION — not from this lesson
- The answer must NOT appear anywhere in the full lesson text — verify every word
- Fill-in-the-blank statement form only (no question words)
- Answer in ALL CAPS, one clear answer (no slashes unless truly multiple valid answers)
- NEVER yes/no. NEVER a number (use MATH for those).

Respond with valid JSON only: {"question": "...", "answer": "..."}`
      }],
    })
    const content = response.content[0]
    if (content.type !== 'text') return
    try {
      const raw = content.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
      const fix = JSON.parse(raw)
      if (fix.question && fix.answer && !pkAnswerInLesson(fix.answer, hunks)) {
        updated[hi].questions[qi] = { ...updated[hi].questions[qi], question: fix.question, answer: fix.answer }
        console.log(`Fixed PK hunk ${hunk.number}: "${fix.question}" → ${fix.answer}`)
      } else if (fix.answer) {
        console.warn(`PK replacement answer still in lesson text, skipping: ${fix.answer}`)
      }
    } catch (e) {
      console.error('PK fix parse failed:', e)
    }
  }))

  return updated
}

const STYLE_INSTRUCTIONS: Record<string, string> = {
  humor: 'Use a playful, humorous tone throughout — include funny analogies, light jokes, and witty observations while keeping all facts accurate.',
  story: 'Give the lesson a story shape — a clear beginning, middle, and end, where each hunk follows on from the last (e.g. a process from start to finish, an animal\'s life cycle, or real events in order). Follow real subjects of the topic, not invented characters, and teach the facts as the story moves forward.',
  science: 'Use a curious, exploratory tone focused on discovery — frame content as exciting experiments, questions to investigate, and scientific revelations.',
  realworld: 'Emphasize real-world applications — show how this topic connects to careers, everyday decisions, current events, and practical life skills.',
  mystery: 'Build curiosity by opening with something real about the topic that is surprising or not yet explained, then reveal the facts that explain it, hunk by hunk. Write normal lesson prose in third person — no narrator character, no investigator or detective role, no addressing the reader as a sleuth, and no made-up story. The suspense comes only from the real facts.',
  mockserious: 'Write in an absurdly over-serious academic tone, as if every detail of the topic is of grave global importance. The humor comes entirely from the mismatch between the formal tone and the content.',
  timetraveler: 'Move the lesson through time: each hunk jumps to a key moment for this topic, in order. State the year, describe what was happening then, and point out what changed compared with the earlier moments and with today. Plain third-person teaching — no time-traveler narrator, and do not address the reader as "time traveler".',
  explorer: 'Take an explorer\'s approach to the topic: go out to where it is found and look closely — what it looks like up close, where it lives or happens, what is surprising on a first look. Write normal third-person lesson prose with no explorer character, NOT journal or diary entries (no dates, "Day 1", or "Entry" headings). Never address the reader as "explorer" ("Hey explorer", "Welcome, explorer", "Explorers, …") — just describe the explorer\'s view of the topic.',
  bigquestion: 'Build the lesson around real questions about the topic itself — direct questions the facts answer, such as "Why do bats sleep upside down?" or "How did the pyramids get built without machines?" Ask the question, then teach the facts that answer it. NEVER use "what if" questions or hypotheticals, and do not drift into abstract philosophy — every question must be about this topic.',
  patterndetective: 'Teach by finding the patterns in the topic itself — repeating shapes, cycles, sequences, rules, cause-and-effect chains, and things that keep showing up. Point out each pattern plainly, give the facts that show it, and connect patterns to each other. Do NOT use a detective character, detective language ("clues", "case", "suspect", "detective"), or address the reader as a detective — the focus is the patterns, not a role.',
  mythvsreality: 'For each major fact, first state the common myth or misconception, then reveal the real truth with evidence. Teach entirely by contrast — assumption vs. reality.',
  sensory: 'Make the lesson richly sensory — weave in sights, sounds, textures, temperatures, and smells connected to the topic so the student can feel they are physically inside the subject.',
  experimental: 'Use thought experiments, hypotheticals, and what-ifs to teach. "What if gravity reversed?" "Imagine you had to explain this to an alien." Teach through imaginative speculation grounded in real facts.',
  identity: 'Frame each hunk through the lens of identity, belonging, and empowerment. Connect the topic to who the student is, the communities they belong to, and the future they can shape.',
  humanweirdness: 'Spotlight the strangest, most counterintuitive, and most delightfully weird aspects of the topic. Every hunk should contain at least one fact that makes the student think "wait — WHAT?"',
}

const GENRE_INSTRUCTIONS: Record<string, string> = {
  science: 'Apply a science and nature lens throughout — emphasize observation, evidence, natural phenomena, living systems, the scientific method, and discovery.',
  history: 'Apply a history lens throughout — emphasize timeline, cause and effect, key figures, primary sources, cultural change, and why events still matter today.',
  math: 'Apply a mathematics lens throughout — emphasize numbers, patterns, measurement, logic, and problem-solving connections within the topic.',
  geography: 'Apply a geography and world cultures lens throughout — emphasize place, environment, climate, maps, migration, and how different peoples relate to this topic.',
  literature: 'Apply a language arts and literary lens throughout — emphasize storytelling, metaphor, narrative structure, author\'s craft, and the power of words and stories.',
  health: 'Apply a health and wellness lens throughout — emphasize the human body, mental health, nutrition, movement, and how this topic connects to taking care of oneself.',
  arts: 'Apply an arts and music lens throughout — emphasize creativity, expression, aesthetics, cultural meaning, and how artists and musicians relate to this topic.',
  technology: 'Apply a technology and innovation lens throughout — emphasize invention, engineering, systems thinking, digital tools, and how technology intersects this topic.',
  sel: 'Apply a social-emotional learning lens throughout — emphasize feelings, relationships, coping strategies, identity, empathy, and community connection.',
}

// Step 1 of lesson generation: research the topic on the web and return a
// compact fact sheet with sources. Uses a low-cost model because reading
// search results is most of the tokens.
async function researchFacts(client: Anthropic, topic: string, ageGroup: string, avoid = ''): Promise<string> {
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `You are researching facts for an educational lesson about "${topic}" for ${ageGroup}.

${avoid ? `Word Up already has lessons on this topic: ${avoid}. Research facts for a DIFFERENT angle than those lessons, so the new lesson isn't a repeat.

` : ''}Use web search to find the key facts a lesson on this topic would state — especially dates, numbers, measurements, names, records, and how/why things work. Prefer authoritative sources: government agencies, universities, museums, encyclopedias, established science or history organizations.

STATISTICS: numbers like spending, populations, percentages and records change from year to year, and different pages give different years' figures. For every such number, write the exact year it applies to and whether it is an actual result or a forecast/estimate, e.g. "Americans spent $12.2 billion on Halloween in 2023 (actual, NRF)". Prefer the most recent year you can confirm, and never list two different years' figures for the same statistic unless both are clearly labeled with their year.

Then reply with ONLY a fact sheet:
- 20–35 short bullet points, each one specific, verified fact from your search results
- after each fact, the number of its source in brackets, e.g. [2]
- then a "Sources:" list numbered to match, each as "Page title — URL"
Only include facts you actually found in the search results. Do not add anything from memory.`,
    },
  ]
  let message: Anthropic.Message | null = null
  // Server-side search can pause a long turn (pause_turn); send the partial
  // turn back to continue. Capped so it can't loop.
  for (let attempt = 0; attempt < 3; attempt++) {
    message = await client.messages
      .stream({
        model: 'claude-haiku-5-5',
        max_tokens: 16000,
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }],
        messages,
      })
      .finalMessage()
    if (message.stop_reason !== 'pause_turn') break
    messages.push({ role: 'assistant', content: message.content })
  }
  console.log('research usage:', JSON.stringify(message?.usage))
  // The fact sheet is the text written after the last search result.
  const content = message?.content ?? []
  const lastSearchIdx = content.map(b => b.type).lastIndexOf('web_search_tool_result')
  const sheet = content
    .slice(lastSearchIdx + 1)
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('')
    .trim()
  if (!sheet) throw new Error('Could not research this topic right now. Please try again.')
  return sheet
}

// The first balanced {...} in text, skipping braces inside JSON strings.
function firstJsonObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
    } else if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1)
  }
  return null
}

// Story lessons: make-believe stories (no research, no fact check), written
// for the age group — rhythmic and playful for little ones, imaginative for
// older spellers. Marked with the #Story hashtag.
export const STORY_TYPES: Record<string, string> = {
  rhyming: 'a rhyming, sing-song story with a repeating refrain',
  silly: 'a silly, funny story full of giggles and surprises',
  animals: 'a story about animal friends',
  adventure: 'an exciting adventure or quest',
  mystery: 'a gentle mystery with clues to solve',
  fantasy: 'a fantasy story with magic, dragons or enchanted places',
  space: 'a space adventure among planets and stars',
  friendship: 'a heartwarming story about friendship and kindness',
  feelings: 'a story about big feelings and how a character handles them',
  ocean: 'an underwater ocean adventure',
}
export interface StoryOptions { type?: string; types?: string[]; other?: string; idea?: string }

function storyInstruction(topic: string, ageGroup: string, story: StoryOptions): string {
  // Names picked at random for every story — AI writers otherwise reuse the
  // same few (Mara, Pip…). A name given in the story idea wins.
  const [hero, friend, other] = pickNames(3)
  const young = /young children|6.8/i.test(ageGroup)
  const mid = /children|9.11/i.test(ageGroup) && !young
  // Up to 2 kinds blended together, plus anything typed in "Something else".
  const kinds = [...(story.types ?? (story.type ? [story.type] : []))].map(t => STORY_TYPES[t]).filter(Boolean).slice(0, 2)
  if (story.other?.trim()) kinds.push(`a story that is ${story.other.trim()}`)
  const kind = kinds.length ? kinds.join(', blended with ') : 'an imaginative story'
  return `STORY LESSON — this lesson is a MAKE-BELIEVE STORY, not a factual lesson. For this lesson these rules REPLACE the content rules about facts, verification, citations and "no invented characters":
- Write ${kind} about: "${topic}".${story.idea?.trim() ? ` Story idea / favorite things to include: ${story.idea.trim()}.` : ''}
- Each hunk: 6–8 sentences (this replaces the usual 4–6), so the story has room to unfold.
- Invented characters, talking animals, magic and imagination are welcome. Keep each character's name the same all the way through.
- NAMES: unless the story idea above names the hero, the main character is named ${hero}; if more named characters are needed, use ${friend} and then ${other}. Never use these overused names: ${OVERUSED_NAMES.join(', ')}.
- Never give characters a specific age or age label (no numbers like \"15\" or \"a 12-year-old\", no \"teenage\"/\"teen\"/\"tween\"), and don't base a character's age on the reader's age group. Describe people simply instead — a young boy, a young girl, a young man, a young woman, an old man, a sweet old lady.
- The 8 hunks tell ONE continuous story in order: a clear beginning (who, where, what they want), a middle (a problem or adventure that builds), and a satisfying, happy or hopeful ending in hunk 8.
${young
  ? `- For little ones (${ageGroup}): rhythmic and playful, like a picture book read aloud. Use rhyme, a repeating line or refrain that comes back in most hunks (e.g. "Up, up, up went the little red kite!"), sound words (splash! zoom!), very short sentences and simple, familiar words. Warm and gentle — nothing scary.`
  : mid
    ? `- For ${ageGroup}: lively and imaginative, with vivid description, a little suspense, humor and a character the reader roots for. Some rhythm and fun word play is welcome.`
    : `- For ${ageGroup}: rich and imaginative — interesting choices, vivid settings, real stakes and some depth (courage, curiosity, kindness, what-would-you-do moments). Respectful, never babyish.`}
- OPENING: begin in the middle of something happening — the place, the weather, a sound, an action (e.g. "Rain drummed on the lighthouse roof all night."). Do NOT start by introducing the main character: no "Meet…", "This is…", "There once was a…named…", "Once upon a time there lived…" or "Hi, my name is…". The character comes in naturally once the story is moving. The first sentence must still be clear to a speller who only hears it.
- Questions follow all the usual rules: KNOWN and SEMI-OPEN answers come word for word from the story text; MATH can count things in the story; PRIOR KNOWLEDGE asks about the real world the story touches (e.g. real animals, places, weather); OPEN and VAKT invite imagination and feelings ("Imagine you are riding the dragon — what do you see?"). Writing prompts invite the speller's own ideas for the story.
- KEYWORDS are spelling words from the story, age-appropriate as usual.
- "citations" must be an empty array [] (it's a made-up story). Include "#Story" in the hashtags.`
}

export async function generateLesson(topic: string, ageGroup: string, style?: string | string[], genre?: string | string[], story?: StoryOptions): Promise<Lesson> {
  // At most 2 tones — stacking more made lessons repetitive and lower quality.
  const styleKeys = (Array.isArray(style) ? style : (style ? [style] : [])).filter(s => STYLE_INSTRUCTIONS[s]).slice(0, 2)
  const combinedStyle = styleKeys.map(s => STYLE_INSTRUCTIONS[s]).join(' ')
  const styleInstruction = combinedStyle
    ? `\n\nTONE INSTRUCTIONS: ${combinedStyle}
HOW TO USE THE TONE: The tone sets the DIRECTION of the lesson — the angle it takes and the order facts unfold in — NOT a character's voice. Write in a clear, plain teaching voice (third person). No narrator persona, no role-play, no made-up characters speaking, and no nicknames for the reader.
CLARITY COMES FIRST: A practitioner reads every hunk aloud to a speller, so every sentence must make complete sense on its own, read aloud, with no context. Every sentence must be about the topic. Cut anything vague, cute, or confusing — if a sentence would sound odd read aloud, rewrite it plainly. The tone must never cost clarity or accuracy.
Do not repeat the same opener, catchphrase, or phrasing from hunk to hunk — vary sentence starts so each hunk reads fresh.`
    : ''
  // Up to 2 genres. Two make a cross-subject lesson that weaves both lenses.
  const genreKeys = (Array.isArray(genre) ? genre : (genre ? [genre] : [])).filter(g => GENRE_INSTRUCTIONS[g]).slice(0, 2)
  const genreInstruction = genreKeys.length === 1
    ? `\n\nGENRE LENS: ${GENRE_INSTRUCTIONS[genreKeys[0]]}`
    : genreKeys.length === 2
      ? `\n\nCROSS-SUBJECT LESSON — weave BOTH of these lenses together throughout, so most hunks connect the two subjects (don't just alternate between them):\n1. ${GENRE_INSTRUCTIONS[genreKeys[0]]}\n2. ${GENRE_INSTRUCTIONS[genreKeys[1]]}`
      : ''
  const client = new Anthropic()

  // Two steps, so first drafts don't need several fact checks without
  // making each lesson expensive:
  // 1. A low-cost model web-searches the topic and returns a short fact
  //    sheet with sources (searching with the writer model itself cost
  //    ~$2.60 and ~6 minutes per lesson — it re-reads every search result).
  // 2. The writer uses only that fact sheet for specific facts, and its
  //    citations are the pages actually found.
  // Stories are make-believe: no web research.
  // Lessons already in the library on this topic: the new one takes a different direction.
  const similar = await findSimilarLessons(story ? `${topic} ${story.idea ?? ''}` : topic).catch(() => [])
  if (similar.length) console.log('similar lessons:', similar.map(s => s.title).join(' | '))
  const newDirection = newDirectionInstruction(similar)
  const factSheet = story ? '' : await researchFacts(client, topic, ageGroup, similar.map(s => `"${s.title}"`).join(', '))

  const message = await client.messages
    .stream({
      model: 'claude-sonnet-5-5',
      max_tokens: 32000,
      system: SYSTEM_PROMPT,
      // Thinking off for the writing step: the facts are already researched,
      // and with thinking on it spent its whole output budget before writing.
      // (Sonnet 5.5 turns thinking off with 'between_tools'; this SDK version
      // doesn't have that type yet.)
      thinking: { type: 'between_tools' } as unknown as Anthropic.ThinkingConfigParam,
      output_config: { effort: 'medium' },
      messages: [
        {
          role: 'user',
          content: story ? `Generate a complete letterboard lesson written for ${ageGroup}.

${storyInstruction(topic, ageGroup, story)}${newDirection}` : `Generate a complete letterboard lesson about "${topic}" written for ${ageGroup}.${styleInstruction}${genreInstruction}${newDirection}

VERIFIED FACT SHEET (researched from the web just now):
${factSheet}

FACT RULES: Every specific fact in the lesson — dates, numbers, measurements, names, records, firsts — must come from the fact sheet above. When you use a statistic, state the same year (and forecast vs. actual) the fact sheet gives for it; never attach a number to a different year, and don't mix figures from different years for the same statistic in a way that could look contradictory. Do not add specific facts from memory that are not on it; general, common-knowledge explanations are fine. Your citations must be sources listed on the fact sheet, written as "Page title — URL".`,
        },
      ],
    })
    .finalMessage()

  console.log('stop_reason:', message.stop_reason, 'usage:', JSON.stringify(message.usage))
  if (message.stop_reason === 'max_tokens') {
    throw new Error('The lesson came out too long. Please try again.')
  }
  const finalText = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('')
  if (!finalText.trim()) {
    throw new Error('Unexpected response from Claude. Please try again.')
  }
  const content = { text: finalText }

  console.log('raw response (first 300 chars):', content.text.slice(0, 300))
  console.log('raw response (last 300 chars):', content.text.slice(-300))

  let parsed: { title: string; hunks: (Hunk & { imageQuery?: string })[]; citations: string[]; hashtags?: string[] }
  const raw = content.text.trim()
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Strip markdown code fences if present
    const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    try {
      parsed = JSON.parse(stripped)
    } catch {
      // Take the first complete {...} object — the model sometimes adds a
      // note after the JSON, which made a greedy first-{ to last-} match fail.
      const block = firstJsonObject(stripped)
      if (!block) {
        console.error('Claude raw response:', raw.slice(0, 500))
        throw new Error('Could not parse lesson from Claude response. Please try again.')
      }
      parsed = JSON.parse(block)
    }
  }

  // Sanitize title — strip age group suffix and stray numbering artifacts
  parsed.title = parsed.title
    .replace(/\s*[–—-]+\s*(Young Children|Children|Tweens|Teens|Adults).*$/i, '') // remove "– Age Group" suffix
    .replace(/^\d+[).]\s*/g, '')   // remove leading "1) " or "1. "
    .replace(/[)]\s*\d+\s*$/g, '') // remove trailing ") 1"
    .replace(/\s{2,}/g, ' ')
    .trim()

  // Fetch Unsplash images for each hunk
  const unsplashKey = process.env.UNSPLASH_ACCESS_KEY
  console.log('Unsplash key present:', !!unsplashKey)
  const hunksWithImages = await Promise.all(
    parsed.hunks.map(async (hunk) => {
      const { imageQuery, ...hunkData } = hunk
      console.log('imageQuery for hunk', hunk.number, ':', imageQuery)
      if (!unsplashKey || !imageQuery) return hunkData

      try {
        const res = await fetch(
          `https://api.unsplash.com/search/photos?query=${encodeURIComponent(imageQuery)}&per_page=1&orientation=landscape`,
          { headers: { Authorization: `Client-ID ${unsplashKey}` } }
        )
        console.log('Unsplash response status for hunk', hunk.number, ':', res.status)
        if (!res.ok) return hunkData
        const data = await res.json()
        const photo = data.results?.[0]
        if (!photo) return hunkData
        console.log('Got image for hunk', hunk.number, ':', photo.urls.regular.slice(0, 60))
        return {
          ...hunkData,
          imageUrl: photo.urls.regular,
          imageAlt: photo.alt_description || imageQuery,
        }
      } catch (err) {
        console.error('Unsplash fetch error for hunk', hunk.number, ':', err)
        return hunkData
      }
    })
  )

  // Enforce: any question whose answer is a number must be MATH
  const correctedHunks = hunksWithImages.map(hunk => ({
    ...hunk,
    questions: hunk.questions.map(q => {
      if (q.type !== 'MATH' && /^\s*[\d,.\-]+\s*$/.test(q.answer ?? '')) {
        return { ...q, type: 'MATH' as const }
      }
      return q
    }),
  }))

  // Fetch YouTube short videos for VAKT questions
  const youtubeKey = process.env.YOUTUBE_API_KEY
  const hunksWithYoutube = youtubeKey
    ? await Promise.all(correctedHunks.map(async hunk => ({
        ...hunk,
        questions: await Promise.all(hunk.questions.map(async q => {
          const vaktQ = q as typeof q & { youtubeQuery?: string; youtubeDescription?: string }
          if (q.type !== 'VAKT' || !vaktQ.youtubeQuery) return q
          try {
            // Checked pick (see lib/youtubePicker.ts) — never just the first result.
            const picked = await pickYoutubeVideo({
              query: vaktQ.youtubeQuery,
              description: vaktQ.youtubeDescription,
              activity: q.question,
              lessonTitle: parsed.title,
              ageGroup,
            })
            return picked ? { ...q, youtubeVideoId: picked.videoId, youtubeVideoTitle: picked.title, youtubeDuration: picked.duration } : q
          } catch {
            return q
          }
        })),
      })))
    : correctedHunks

  // Programmatically verify and fix any PK questions whose answer is in the hunk text
  const hunksChecked = await fixBadPriorKnowledge(hunksWithYoutube as Lesson['hunks'], client)
  // 5–7 spelling words per hunk, none repeated in the lesson, none too long for the
  // age group (fixes only capitalization).
  const hunksVerified = await enforceKeywords(hunksChecked, client, ageGroup).catch(() => hunksChecked)

  const lesson: Lesson = {
    id: uuidv4(),
    topic,
    ageGroup,
    title: parsed.title,
    createdAt: new Date().toISOString(),
    hunks: hunksVerified,
    citations: story ? [] : parsed.citations,
    hashtags: story
      ? ['#Story', ...(parsed.hashtags ?? []).filter(h => !/^#?story$/i.test(h))]
      : parsed.hashtags ?? [],
  }

  // Two VAKT sensory-break games (after pages 3 and 6). Never block a lesson on them.
  const annotated = await annotateKeywords(lesson, client)
  const withBreaks = await addBrainBreaks(annotated).catch(() => annotated)
  // Extra "Watch & listen" clips for sensory-rich topics (none for abstract ones).
  return addWatchVideos(withBreaks).catch(() => withBreaks)
}
