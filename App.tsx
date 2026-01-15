
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { fetchRandomSentence, generateSpeech } from './services/geminiService';
import { JapaneseSentence, AppState, JLPTLevel } from './types';
import { decodeBase64, decodeAudioData } from './utils/audio';

const JLPT_LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const App: React.FC = () => {
  const [level, setLevel] = useState<JLPTLevel>('N5');
  const [sentence, setSentence] = useState<JapaneseSentence | null>(null);
  const [userInput, setUserInput] = useState('');
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [showHint, setShowHint] = useState(false);
  
  // History State
  const [history, setHistory] = useState<{sentence: JapaneseSentence, audio: string}[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);

  const normalize = (str: string) => {
    return str
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()！？。、]/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  };

  const playSuccessSound = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);
    
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  }, []);

  const initSession = useCallback(async (targetLevel: JLPTLevel = level) => {
    setAppState(AppState.LOADING);
    setUserInput('');
    setIsCorrect(false);
    setShowHint(false);
    setAudioBase64(null);
    setHistoryIndex(null);
    
    try {
      const newSentence = await fetchRandomSentence(targetLevel);
      setSentence(newSentence);
      
      const audioData = await generateSpeech(newSentence.kanji, newSentence.kana);
      if (audioData) setAudioBase64(audioData);
      setAppState(AppState.LISTENING);
    } catch (error) {
      console.error("Initialization error", error);
      setAppState(AppState.IDLE);
    }
  }, [level]);

  const handleLevelChange = (newLevel: JLPTLevel) => {
    if (newLevel === level) return;
    setLevel(newLevel);
    initSession(newLevel);
  };

  const playAudio = useCallback(async () => {
    const activeAudio = historyIndex !== null ? history[historyIndex].audio : audioBase64;
    if (!activeAudio) return;
    
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const binary = decodeBase64(activeAudio);
    const audioBuffer = await decodeAudioData(binary, ctx);
    
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start();
  }, [audioBase64, history, historyIndex]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUserInput(val);

    if (sentence && historyIndex === null) {
      const normalizedInput = normalize(val);
      const isKanjiMatch = normalizedInput === normalize(sentence.kanji);
      const isKanaMatch = normalizedInput === normalize(sentence.kana);

      if (isKanjiMatch || isKanaMatch) {
        setIsCorrect(true);
        setAppState(AppState.FINISHED);
        playSuccessSound();
        // Save to history
        if (audioBase64) {
          setHistory(prev => [...prev, { sentence, audio: audioBase64 }]);
        }
      }
    }
  };

  const navigateHistory = (direction: 'prev' | 'next') => {
    if (direction === 'prev') {
      if (historyIndex === null) {
        if (history.length > 0) setHistoryIndex(history.length - 1);
      } else if (historyIndex > 0) {
        setHistoryIndex(historyIndex - 1);
      }
    } else {
      if (historyIndex !== null) {
        if (historyIndex < history.length - 1) {
          setHistoryIndex(historyIndex + 1);
        } else {
          setHistoryIndex(null);
        }
      }
    }
  };

  const getCharStatus = (char: string, index: number) => {
    if (!sentence || index >= userInput.length) return 'neutral';
    const targetChar = sentence.kanji[index];
    const userChar = userInput[index];
    if (userChar === targetChar) return 'correct';
    return 'incorrect';
  };

  useEffect(() => {
    initSession();
  }, []);

  const displayedSentence = historyIndex !== null ? history[historyIndex].sentence : sentence;
  const isViewingHistory = historyIndex !== null;
  const canGoBack = history.length > 0 && (historyIndex === null || historyIndex > 0);
  const canGoForward = historyIndex !== null;

  const fadeUp = "animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-forwards";

  return (
    <div className="min-h-screen flex flex-col items-center p-8 bg-[#fdfdfd] text-[#2c2c2c] selection:bg-gray-100 font-sans transition-all duration-700">
      
      {/* JLPT Level Scroller */}
      <nav className="fixed top-12 flex items-center justify-center space-x-8 z-10">
        {JLPT_LEVELS.map((lvl) => (
          <button
            key={lvl}
            onClick={() => handleLevelChange(lvl)}
            className={`text-xs font-semibold tracking-[0.4em] transition-all duration-300 ${
              level === lvl 
                ? 'text-black scale-125' 
                : 'text-gray-200 hover:text-gray-400'
            }`}
          >
            {lvl}
          </button>
        ))}
      </nav>

      {/* History Toggle Button (Right Side) */}
      {history.length > 0 && (
        <div className="fixed right-12 top-1/2 -translate-y-1/2 flex flex-col items-center space-y-4 z-20">
          <button
            onClick={() => navigateHistory('prev')}
            disabled={!canGoBack}
            className={`p-4 rounded-full border border-gray-100 bg-white shadow-sm transition-all duration-300 active:scale-90 disabled:opacity-0 ${canGoBack ? 'hover:shadow-md hover:border-gray-200 text-gray-400 hover:text-black' : 'pointer-events-none'}`}
            title="Previous Sentence"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          
          {isViewingHistory && (
            <button
              onClick={() => navigateHistory('next')}
              className="p-4 rounded-full border border-gray-100 bg-white shadow-sm transition-all duration-300 hover:shadow-md hover:border-gray-200 text-gray-400 hover:text-black active:scale-90"
              title="Forward"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {isViewingHistory && (
            <span className="text-[10px] text-gray-300 uppercase tracking-widest font-bold rotate-90 mt-8">
               {historyIndex + 1} / {history.length}
            </span>
          )}
        </div>
      )}

      <div className="max-w-2xl w-full flex-grow flex flex-col items-center justify-center space-y-16">
        
        <header className="text-center opacity-40">
          <h1 className="text-sm font-medium tracking-[0.3em] uppercase">
            {isViewingHistory ? 'Review Mode' : 'Zen Listen'}
          </h1>
        </header>

        {/* Audio Action */}
        <div className="flex flex-col items-center space-y-8">
          <button
            onClick={playAudio}
            disabled={(!isViewingHistory && (appState === AppState.LOADING || !audioBase64)) || (isViewingHistory && !history[historyIndex].audio)}
            className={`group relative w-24 h-24 rounded-full flex items-center justify-center transition-all duration-500 bg-white border border-gray-100 shadow-sm hover:shadow-lg hover:border-gray-200 active:scale-95 disabled:opacity-30 ${
              appState === AppState.LOADING ? 'animate-pulse' : ''
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className={`w-10 h-10 transition-colors ${(!audioBase64 && !isViewingHistory) ? 'text-gray-200' : 'text-gray-400 group-hover:text-black'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            </svg>
            {appState === AppState.LOADING && (
              <div className="absolute inset-0 rounded-full border-2 border-black border-t-transparent animate-spin opacity-10" />
            )}
          </button>
        </div>

        {/* Typing Area (Only shown when not reviewing or reviewing the very last thing you just did) */}
        {!isViewingHistory && (
          <div className="w-full space-y-12">
            <div className="relative group flex flex-col items-center">
              {/* Success Checkmark */}
              {isCorrect && (
                <div className="absolute -top-12 animate-in zoom-in fade-in duration-500 fill-mode-forwards">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-green-500" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
              )}
              
              <input
                autoFocus
                spellCheck={false}
                autoComplete="off"
                type="text"
                value={userInput}
                onChange={handleInputChange}
                disabled={isCorrect}
                placeholder={appState === AppState.LOADING ? "Fetching..." : "Listen and type..."}
                className={`w-full bg-transparent text-center text-4xl font-normal focus:outline-none placeholder-gray-100 py-6 transition-all duration-500 ${
                  isCorrect ? 'text-green-600 scale-105' : 'text-black'
                }`}
              />
              <div className={`h-[1px] transition-all duration-1000 ease-out ${isCorrect ? 'bg-green-400 w-full' : 'bg-gray-100 w-32 group-focus-within:bg-black group-focus-within:w-64'}`} />
            </div>

            {/* Feedback Chars */}
            {!isCorrect && userInput.length > 0 && sentence && (
              <div className={`flex flex-wrap justify-center gap-2 ${fadeUp}`}>
                {sentence.kanji.split('').map((char, idx) => {
                  const status = getCharStatus(char, idx);
                  const isPunctuation = /[.,\/#!$%\^&\*;:{}=\-_`~()！？。、]/.test(char);
                  
                  return (
                    <span
                      key={idx}
                      className={`text-2xl w-8 text-center transition-all duration-300 ${
                        status === 'correct' ? 'text-black font-medium' : 
                        status === 'incorrect' ? 'text-red-300' : 
                        'text-gray-100'
                      }`}
                    >
                      {status === 'correct' || isPunctuation ? char : (idx < userInput.length ? '●' : '_')}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Completion View / History View */}
        {(isCorrect || isViewingHistory) && displayedSentence && (
          <div className={`flex flex-col items-center space-y-12 w-full ${fadeUp}`}>
            <div className="text-center space-y-6">
              <div className="space-y-2">
                <p className="text-5xl font-normal text-black leading-snug">{displayedSentence.kanji}</p>
                <p className="text-xl text-gray-400 font-light italic">{displayedSentence.kana}</p>
              </div>
              <div className="pt-2 max-w-lg mx-auto">
                <p className="text-2xl text-gray-600 font-light tracking-wide">{displayedSentence.translation}</p>
              </div>
            </div>
            
            <button
              onClick={() => isViewingHistory ? setHistoryIndex(null) : initSession()}
              className="px-12 py-5 bg-black text-white rounded-full text-xs font-semibold hover:bg-gray-800 transition-all hover:px-14 active:scale-95 tracking-[0.4em] uppercase shadow-lg shadow-black/5"
            >
              {isViewingHistory ? 'Back to Current' : 'Next Sentence'}
            </button>
          </div>
        )}

        {/* Help / Hint */}
        {!isCorrect && !isViewingHistory && appState !== AppState.LOADING && (
          <div className="pt-16">
            <button
              onClick={() => setShowHint(!showHint)}
              className="text-[10px] text-gray-300 hover:text-gray-500 transition-colors uppercase tracking-[0.4em] font-bold"
            >
              {showHint ? 'Dismiss Hint' : 'Stuck?'}
            </button>
            {showHint && sentence && (
              <div className={`mt-8 text-center space-y-3 ${fadeUp}`}>
                <div className="space-y-1">
                  <p className="text-gray-400 text-lg font-normal tracking-wide">{sentence.kanji}</p>
                  <p className="text-gray-400 text-sm font-light italic">{sentence.kana}</p>
                </div>
                <div className="space-y-1 pt-2">
                  <p className="text-gray-300 text-xs font-light tracking-[0.1em]">{sentence.romaji}</p>
                  <p className="text-gray-300 text-xs italic font-light">{sentence.translation}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="fixed bottom-8 opacity-20 text-[10px] tracking-[0.2em] uppercase font-bold">
        {isViewingHistory ? `Reviewing past sentence` : `Listening at ${level} difficulty`}
      </footer>
    </div>
  );
};

export default App;
