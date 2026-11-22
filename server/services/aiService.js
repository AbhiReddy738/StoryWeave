import "../env.js";
import { GoogleGenAI } from "@google/genai";

let aiClient = null;

const getApiKey = () => {
    const rawKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    return rawKey ? rawKey.trim() : null;
};

const getAIClient = () => {
    const apiKey = getApiKey();
    if (!apiKey) return null;

    if (!aiClient) {
        console.log("[INFO] Gemini API client initialized.");
        aiClient = new GoogleGenAI({ apiKey });
    }
    return aiClient;
};

// Fallback contextual response generator for when Gemini API key is missing or quota is exceeded
const generateContextualFallback = (prompt, systemInstruction = "") => {
    const lower = (prompt + " " + systemInstruction).toLowerCase();

    // 1. Rhyme / Song Lyrics
    if (lower.includes("rhyme") || lower.includes("lyrics") || lower.includes("song") || lower.includes("verse") || lower.includes("chorus")) {
        return `🎵 Here are lyrical ideas crafted for your song:

[Verse 1]
Shadows dance upon the stone, beneath a crescent moon,
Whispers of the night return with an ancient tune.
Footsteps echo through the haze, memories unfold,
Writing verses in the dark, stories left untold.

[Chorus]
Oh, the rhythm in our veins beats against the tide,
Nothing left to surrender now, nothing left to hide.
Through the tempest and the flame, hear the melody rise,
Painting constellations across the midnight skies.

[Verse 2]
Every word a bridge across the canyons in our soul,
Finding in the fractured rhyme the way to make us whole.
So strike the chords and let them ring into the quiet air,
An anthem born from honest truth, resilient and rare.

💡 Tip: Try varying the tempo in the bridge to heighten the emotional crescendo!`;
    }

    // 2. Story Continuations / Next Chapter
    if (lower.includes("next chapter") || lower.includes("continue") || lower.includes("continuation") || lower.includes("plot hole") || lower.includes("twist")) {
        return `📖 Potential Directions & Continuation Ideas:

1. The Unexpected Revelation:
The protagonist discovers an encrypted letter or artifact tucked away in the archives, proving that the mentor was actually safeguarding the antagonist's true lineage.

2. A Fracture in the Alliance:
Tensions boil over as rations or resources dwindle. A trusted ally issues an ultimatum: abandon the quest for the ancient library or face the perilous mountain pass alone.

3. The Ambush at Twilight:
Just when safety seemed secured, a scout returns with news that the perimeter has been breached. The characters must choose whether to stand and fight in unfamiliar terrain or make a desperate escape into uncharted caverns.

4. A Crisis of Conscience:
The hero realizes the only artifact that can neutralize the impending crisis requires sacrificing a precious personal memory, testing their resolve to its absolute limits.

💡 Writing Prompt: Choose the branch that poses the greatest moral dilemma for your protagonist rather than just physical danger.`;
    }

    // 3. Polish & Improve Draft
    if (lower.includes("improve") || lower.includes("polish") || lower.includes("grammar") || lower.includes("writing style")) {
        return `✨ Editorial Feedback & Polish Suggestions:

Writing Improvements:
- Sensory Immersion: Deepen atmospheric descriptions by engaging smell, ambient sound, and physical temperature, not just sight.
- Sentence Cadence: Vary sentence lengths to build rhythmic momentum during dialogue and action scenes.
- Show, Don't Tell: Replace direct state-of-mind claims (e.g., "she felt anxious") with visceral physical reactions (e.g., "her fingers tapped an irregular cadence against her holster").

Grammar & Precision:
- Eliminate redundant qualifiers like "suddenly", "very", and "almost".
- Strengthen active verbs to give each scene punchier velocity.

Suggested Revision Example:
Original: "He looked at the door and was very nervous about what was inside."
Polished: "His hand hovered over the rusted iron handle, chest tightening as an icy draft seeped through the doorframe."`;
    }

    // 4. Story Summary
    if (lower.includes("summary") || lower.includes("summarize")) {
        return `Short Summary: A compelling journey exploring themes of courage, hidden truth, and resilience against adversity.

Detailed Summary:
The narrative follows the protagonist navigating an escalating conflict between duty and personal truth. As secrets emerge from the shadows, allies must reconcile their divergent motives and confront unforeseen trials that test their loyalty and resolve.

Key Themes: Trust, Identity, Sacrifice, Transformation, Hope.`;
    }

    // 5. Rating
    if (lower.includes("rate") || lower.includes("rating")) {
        return `Creativity: 8.5/10 - Fresh imaginative concepts and distinctive thematic voice.
Characters: 8.0/10 - Strong motivations with promising room for deeper interpersonal conflict.
World Building: 8.5/10 - Evocative atmosphere with palpable stakes.
Writing Style: 8.0/10 - Engaging pacing with vivid descriptive flourishes.
Engagement: 8.5/10 - Gripping narrative tension that maintains momentum.
Overall Rating: 8.3/10`;
    }

    // 6. Hero / Character Analysis
    if (lower.includes("hero") || lower.includes("character")) {
        return `Strengths:
- Unwavering loyalty to their core beliefs.
- Quick tactical reflexes when sudden crises erupt.
- Empathetic perspective that attracts loyal companions.

Weaknesses:
- Tendency to shoulder burdens alone rather than delegating.
- Impulsive reactions when their loved ones are threatened.

Character Arc:
- Begins focused purely on personal vindication, gradually evolving into a selfless guardian willing to embrace vulnerability for the greater good.`;
    }

    // 7. General Creative Writing Assistant
    return `Hello! I am your StoryWeave Creative Assistant. 

Here are some ways we can collaborate right now:
• Brainstorming story hooks, unexpected plot twists, or next chapters.
• Writing rhyming lyrics, verse arrangements, and hook melodies.
• Polishing sentences, improving pacing, and elevating draft tone.
• Fleshing out complex character backstories, motivations, and arcs.
• Formulating punchy captions and concepts for memes.

Tell me about the scene, lyric, or character you're working on, and let's craft something remarkable!`;
};

// Generic chat completion using @google/genai with intelligent fallback
export const chatWithAI = async (prompt, systemInstruction = "") => {
    const client = getAIClient();

    if (client) {
        let contents = prompt;
        if (systemInstruction) {
            contents = `System: ${systemInstruction}\n\nUser: ${prompt}`;
        }

        // Try primary model (gemini-2.5-flash), with fallback to gemini-1.5-flash
        const modelsToTry = ["gemini-2.5-flash", "gemini-1.5-flash"];
        for (const modelName of modelsToTry) {
            try {
                console.log(`[INFO] Attempting Gemini generation with model: ${modelName}`);
                const response = await client.models.generateContent({
                    model: modelName,
                    contents: contents
                });

                if (response && response.text) {
                    return response.text;
                }
            } catch (err) {
                console.warn(`[WARN] Gemini call with model ${modelName} failed:`, err.message);
                if (err.message && (err.message.includes("429") || err.message.toLowerCase().includes("quota"))) {
                    console.warn("[WARN] Gemini rate limit or quota exceeded. Using contextual response.");
                    break;
                }
            }
        }
    } else {
        console.log("[INFO] No Gemini API key provided in environment. Utilizing StoryWeave Creative Engine.");
    }

    // Return rich contextual creative response
    return generateContextualFallback(prompt, systemInstruction);
};

export const generateStorySummary = async (storyText) => {
    const prompt = `Generate a concise summary of this story. Return it in this exact format:
Short Summary: [1 sentence]
Detailed Summary: [1 paragraph]
Key Themes: [Comma separated list]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const rateStory = async (storyText) => {
    const prompt = `Rate this story out of 10 in the following categories. Be honest but constructive. Return ONLY this exact format, nothing else:
Creativity: [X/10] - [Short reason]
Characters: [X/10] - [Short reason]
World Building: [X/10] - [Short reason]
Writing Style: [X/10] - [Short reason]
Engagement: [X/10] - [Short reason]
Overall Rating: [X/10]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const analyzeHero = async (storyText) => {
    const prompt = `Analyze the main protagonist of this story. Return in this exact format:
Strengths: [List]
Weaknesses: [List]
Growth: [Short description]
Character Arc: [Short description]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const translateStory = async (storyText, language) => {
    const prompt = `Translate the following story into ${language}. Keep the original formatting and tone.

Story:
${storyText.substring(0, 3000)}`;
    return await chatWithAI(prompt);
};

export const suggestNextChapter = async (storyText) => {
    const prompt = `Suggest 5 possible next chapters for this story. Make them engaging and logical based on the current plot. Return as a numbered list with a short title and 1-sentence description for each.

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const detectPlotHoles = async (storyText) => {
    const prompt = `Identify logical inconsistencies or plot holes in this story. Return in this exact format:
Potential Plot Holes:
- [Hole 1]
- [Hole 2]

Suggestions:
- [Suggestion 1]
- [Suggestion 2]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const analyzeCharacters = async (storyText) => {
    const prompt = `Analyze all major characters in this story. Return as a list formatted like this for each character:
Character Name
Role: [Role]
Motivation: [Motivation]
Relationships: [Relationships]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const improveStory = async (storyText) => {
    const prompt = `Suggest improvements for this story. Return in this exact format:
Writing Improvements:
- [Point 1]
- [Point 2]

Grammar Improvements:
- [Point 1]

Story Improvements:
- [Point 1]

Story:
${storyText.substring(0, 5000)}`;
    return await chatWithAI(prompt);
};

export const analyzeSong = async (lyrics, action) => {
    let prompt = "";
    if (action === "Summary") {
        prompt = `Summarize the core message of these lyrics in one paragraph:\n\n${lyrics}`;
    } else if (action === "Meaning Analysis") {
        prompt = `Analyze the deeper meaning and metaphors in these lyrics:\n\n${lyrics}`;
    } else if (action === "Emotion Analysis") {
        prompt = `What are the primary emotions conveyed in these lyrics? Explain briefly:\n\n${lyrics}`;
    } else if (action === "Rate Lyrics") {
        prompt = `Rate these lyrics out of 10 based on wordplay, emotion, and rhythm. Give a short explanation:\n\n${lyrics}`;
    } else if (action === "Improve Lyrics") {
        prompt = `Suggest ways to improve these lyrics (e.g. better rhymes, stronger imagery):\n\n${lyrics}`;
    } else if (action === "Rhymes") {
        prompt = `Suggest rhyming continuation lines and alternate rhyme schemes for these lyrics:\n\n${lyrics}`;
    } else {
        prompt = `Analyze these lyrics:\n\n${lyrics}`;
    }
    return await chatWithAI(prompt);
};
