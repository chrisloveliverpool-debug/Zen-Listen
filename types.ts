
export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export interface JapaneseSentence {
  kanji: string;
  kana: string;
  translation: string;
  romaji: string;
}

export enum AppState {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  LISTENING = 'LISTENING',
  FINISHED = 'FINISHED'
}
