
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { JapaneseSentence, JLPTLevel } from "../types";

const API_KEY = process.env.API_KEY || "";

export const getGeminiClient = () => {
  return new GoogleGenAI({ apiKey: API_KEY });
};

export async function fetchRandomSentence(level: JLPTLevel): Promise<JapaneseSentence> {
  const ai = getGeminiClient();
  
  const levelDescriptions = {
    'N5': 'Basic expressions and elementary grammar (e.g., particles は, が, に, basic verbs).',
    'N4': 'Daily conversation and basic grammar (e.g., potential form, conditionals like ~たら).',
    'N3': 'Intermediate level sentences used in everyday life, focusing on specific grammar patterns (e.g., ~という, ~はず).',
    'N2': 'Advanced intermediate sentences from varied topics (e.g., business, news) with complex grammar.',
    'N1': 'Highly advanced sentences including literary expressions and complex nuances.'
  };

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Generate a random natural Japanese sentence specifically for the JLPT ${level} level. 
    Focus on vocabulary and grammar found in JLPT ${level} textbooks.
    Level detail: ${levelDescriptions[level]}
    Provide it in a structured JSON format. Ensure the kanji and kana strings are clean. The translation should be natural English.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          kanji: { type: Type.STRING, description: "The sentence using standard Kanji/Kana" },
          kana: { type: Type.STRING, description: "The phonetic reading in Hiragana/Katakana only" },
          translation: { type: Type.STRING, description: "English translation" },
          romaji: { type: Type.STRING, description: "Romaji representation" },
        },
        required: ["kanji", "kana", "translation", "romaji"]
      }
    }
  });

  try {
    const text = response.text.trim();
    return JSON.parse(text);
  } catch (e) {
    console.error("Failed to parse sentence", e);
    // Fallback based on level
    return {
      kanji: level === 'N5' ? "これはペンです。" : "雨が降っているようです。",
      kana: level === 'N5' ? "これはぺんです。" : "あめがふっているようです。",
      translation: level === 'N5' ? "This is a pen." : "It seems to be raining.",
      romaji: level === 'N5' ? "Kore wa pen desu." : "Ame ga futte iru you desu."
    };
  }
}

export async function generateSpeech(text: string, phonetic?: string): Promise<string | undefined> {
  const ai = getGeminiClient();
  
  const prompt = phonetic 
    ? `You are a professional Japanese native narrator. Read this sentence naturally with perfect pitch accent. 
       Text: ${text}
       Phonetic Reading: ${phonetic}`
    : `Read this Japanese sentence clearly and naturally: ${text}`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
}
