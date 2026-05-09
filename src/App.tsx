/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  getDocs, 
  addDoc, 
  serverTimestamp
} from 'firebase/firestore';
import { db, auth } from './firebase';
import confetti from 'canvas-confetti';
import { 
  Trophy, 
  RotateCcw, 
  Timer, 
  Play, 
  Settings2, 
  ChevronRight,
  Dog,
  Leaf,
  Apple
} from 'lucide-react';

// --- Types & Constants ---

type Theme = 'animals' | 'plants' | 'fruits';

interface Card {
  id: string;
  value: string;
  isFlipped: boolean;
  isMatched: boolean;
}

interface RankingEntry {
  id: string;
  userName: string;
  timeElapsed: number;
  score: number;
  theme: string;
  createdAt: any;
}

const THEMES: Record<Theme, string[]> = {
  animals: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵'],
  plants: ['🌵', '🎄', '🌲', '🌳', '🌴', '🌱', '🌿', '☘️', '🍀', '🎍', '🍃', '🍂', '🍁', '🍄', '🌾'],
  fruits: ['🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍'],
};

const PAIR_COUNT = 10;

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Main Component ---

export default function App() {
  const [nickname, setNickname] = useState('');
  const [theme, setTheme] = useState<Theme>('animals');
  const [cards, setCards] = useState<Card[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [matches, setMatches] = useState(0);
  const [score, setScore] = useState(0);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'won'>('idle');
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [isRankingsLoading, setIsRankingsLoading] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Firebase Logic ---

  const fetchRankings = useCallback(async () => {
    setIsRankingsLoading(true);
    const path = 'rankings';
    try {
      const q = query(
        collection(db, path),
        orderBy('timeElapsed', 'asc'),
        limit(10)
      );
      const querySnapshot = await getDocs(q);
      const entries: RankingEntry[] = [];
      querySnapshot.forEach((doc) => {
        entries.push({ id: doc.id, ...doc.data() } as RankingEntry);
      });
      setRankings(entries);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    } finally {
      setIsRankingsLoading(false);
    }
  }, []);

  const submitScore = useCallback(async (finalTime: number, finalScore: number) => {
    const path = 'rankings';
    try {
      await addDoc(collection(db, path), {
        userName: nickname || 'Anonymous',
        timeElapsed: finalTime,
        score: finalScore,
        theme,
        createdAt: serverTimestamp(),
      });
      fetchRankings();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }, [theme, nickname, fetchRankings]);

  // --- Game Logic ---

  const initGame = useCallback(() => {
    if (!nickname.trim()) {
      alert("Please enter a nickname!");
      return;
    }
    const symbols = THEMES[theme].slice(0, PAIR_COUNT);
    const deck: Card[] = [];
    symbols.forEach((symbol, index) => {
      deck.push({ id: `a-${index}`, value: symbol, isFlipped: false, isMatched: false });
      deck.push({ id: `b-${index}`, value: symbol, isFlipped: false, isMatched: false });
    });

    const shuffled = deck.sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setFlippedCards([]);
    setMatches(0);
    setScore(0);
    setTimeElapsed(0);
    setGameState('playing');

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeElapsed((prev) => prev + 1);
    }, 1000);
  }, [theme]);

  const handleCardClick = (index: number) => {
    if (gameState !== 'playing' || flippedCards.length === 2 || cards[index].isFlipped || cards[index].isMatched) return;

    const newCards = [...cards];
    newCards[index].isFlipped = true;
    setCards(newCards);

    const newFlipped = [...flippedCards, index];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [firstIndex, secondIndex] = newFlipped;
      if (newCards[firstIndex].value === newCards[secondIndex].value) {
        setTimeout(() => {
          newCards[firstIndex].isMatched = true;
          newCards[secondIndex].isMatched = true;
          setCards([...newCards]);
          setFlippedCards([]);
          const nextMatches = matches + 1;
          setMatches(nextMatches);
          const nextScore = score + 100;
          setScore(nextScore);
          
          confetti({
            particleCount: 60,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#4F46E5', '#10B981', '#F59E0B']
          });

          if (nextMatches === PAIR_COUNT) {
            setGameState('won');
            if (timerRef.current) clearInterval(timerRef.current);
            submitScore(timeElapsed, nextScore);
          }
        }, 500);
      } else {
        setTimeout(() => {
          newCards[firstIndex].isFlipped = false;
          newCards[secondIndex].isFlipped = false;
          setCards([...newCards]);
          setFlippedCards([]);
        }, 1000);
      }
    }
  };

  useEffect(() => {
    fetchRankings();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchRankings]);

  const getThemeIcon = (t: Theme) => {
    switch (t) {
      case 'animals': return <Dog className="w-5 h-5" />;
      case 'plants': return <Leaf className="w-5 h-5" />;
      case 'fruits': return <Apple className="w-5 h-5" />;
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="h-screen bg-slate-100 flex flex-col overflow-hidden font-sans text-slate-800">
      {/* Top Navigation Bar */}
      <nav className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold">M</div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">MEMORY MASTER</h1>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs uppercase">
               {nickname ? nickname[0] : 'G'}
             </div>
             <span className="text-xs font-bold text-slate-500">{nickname || 'Guest'}</span>
          </div>
            
            {gameState !== 'idle' && (
              <div className="flex gap-2">
                <button 
                  onClick={() => setGameState('idle')}
                  className="bg-slate-100 text-slate-600 px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-200 transition-all"
                >
                  MENU
                </button>
                <button 
                  onClick={initGame}
                  className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-200 active:scale-95 transition-all"
                >
                  RESTART
                </button>
              </div>
            )}
          </div>
      </nav>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar: Stats & Rankings */}
        <aside className="w-80 bg-white border-r border-slate-200 flex flex-col p-6 shrink-0 overflow-y-auto">
          <div className="space-y-6">
            {/* Game Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Time Elapsed</p>
                <p className="text-2xl font-mono font-bold text-rose-500">{formatTime(timeElapsed)}</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Score</p>
                <p className="text-2xl font-mono font-bold text-indigo-600">{score.toLocaleString()}</p>
              </div>
            </div>

            {/* Global Rankings */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  Hall of Fame
                </h3>
                <button onClick={fetchRankings} className="text-[10px] text-indigo-600 font-bold hover:underline">REFRESH</button>
              </div>
              <div className="space-y-2">
                {isRankingsLoading ? (
                  <div className="py-8 text-center text-slate-400 text-xs font-bold animate-pulse">LOADING RANKINGS...</div>
                ) : rankings.length > 0 ? (
                  rankings.map((entry, i) => (
                    <div key={entry.id} className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${i === 0 ? 'bg-indigo-50 border-indigo-100 ring-2 ring-indigo-500 ring-opacity-10' : 'bg-slate-50 border-slate-100'}`}>
                      <span className={`font-bold w-4 text-center text-xs ${i === 0 ? 'text-amber-500' : 'text-slate-400'}`}>{i + 1}</span>
                      <div className="flex-1 flex flex-col min-w-0">
                        <span className="font-bold text-sm text-slate-900 truncate">{entry.userName}</span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase">{entry.theme}</span>
                      </div>
                      <span className="font-mono font-bold text-xs text-indigo-600">{formatTime(entry.timeElapsed)}</span>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-slate-300 text-xs italic">No records yet.</div>
                )}
              </div>
            </div>
          </div>
          
          {/* Support Info */}
          <div className="mt-auto pt-6 border-t border-slate-100">
            <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
              <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Selected Theme</p>
              <div className="flex items-center justify-between mt-1">
                <p className="text-sm font-bold text-indigo-900 capitalize flex items-center gap-2">
                  {getThemeIcon(theme)}
                  {theme}
                </p>
                <div className="flex items-center gap-1">
                     <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse"></span>
                     <span className="text-[10px] font-bold text-indigo-600 tracking-tighter uppercase">{gameState}</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Game Board */}
        <main className="flex-1 p-8 overflow-hidden relative flex flex-col bg-slate-50">
          <div className="relative flex-1 flex flex-col p-4">
            <AnimatePresence mode="wait">
              {gameState === 'idle' ? (
                <motion.div 
                  key="idle"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.05 }}
                  className="flex-1 flex flex-col items-center justify-center gap-6 max-w-2xl mx-auto w-full"
                >
                  <div className="text-center space-y-4">
                    <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white text-3xl font-black mx-auto shadow-2xl shadow-indigo-200">M</div>
                    <h2 className="text-4xl font-black tracking-tight text-slate-900 uppercase">Prepare for Battle</h2>
                    <p className="text-slate-500 font-medium italic">"The fastest mind wins."</p>
                  </div>

                  <div className="w-full max-w-sm space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Enter Your Callsign</label>
                    <input 
                      type="text" 
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="NICKNAME..."
                      className="w-full px-6 py-4 bg-white border-2 border-slate-200 rounded-2xl font-bold focus:border-indigo-600 focus:outline-none transition-all shadow-sm"
                      maxLength={20}
                    />
                  </div>

                  <div className="w-full space-y-3">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center block">Operational Theme</label>
                    <div className="grid grid-cols-3 gap-4 w-full">
                      {(['animals', 'plants', 'fruits'] as Theme[]).map((t) => (
                        <button
                          key={t}
                          onClick={() => setTheme(t)}
                          className={`group relative p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${theme === t ? 'border-indigo-600 bg-white shadow-lg scale-105' : 'border-slate-200 bg-slate-50 hover:border-slate-300'}`}
                        >
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl transition-transform group-hover:scale-110 ${theme === t ? 'bg-indigo-100' : 'bg-white shadow-sm'}`}>
                            {t === 'animals' ? '🦁' : t === 'plants' ? '🌵' : '🍓'}
                          </div>
                          <span className={`font-bold uppercase tracking-widest text-[9px] ${theme === t ? 'text-indigo-600' : 'text-slate-400'}`}>{t}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button 
                    onClick={initGame}
                    className="group relative px-12 py-5 bg-indigo-600 text-white rounded-2xl font-black text-xl hover:bg-indigo-700 transition-all active:scale-95 shadow-2xl shadow-indigo-200 overflow-hidden"
                  >
                    <span className="relative z-10 flex items-center gap-3">
                      START MISSION
                      <Play className="w-5 h-5 fill-current" />
                    </span>
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
                  </button>

                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.2em] mt-8">Memory Factor: High • Latency: Low</div>
                </motion.div>
              ) : (
                <motion.div 
                  key="playing"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="grid grid-cols-5 gap-2 md:gap-3 flex-1 items-center max-w-4xl mx-auto w-full"
                >
                  {cards.map((card, index) => (
                    <motion.div
                      key={card.id}
                      layout
                      onClick={() => handleCardClick(index)}
                      className="aspect-[4/5] cursor-pointer touch-none"
                    >
                      <div className={`relative w-full h-full transition-transform duration-500 preserve-3d ${card.isFlipped || card.isMatched ? 'rotate-y-180' : ''}`}>
                        {/* Card Back */}
                        <div className="absolute inset-0 bg-indigo-600 rounded-lg shadow-[0_3px_0_0_#3730a3] border-2 border-indigo-500 flex items-center justify-center backface-hidden">
                           <span className="text-xl font-black text-white/30 italic">?</span>
                        </div>
                        {/* Card Front */}
                        <div className={`absolute inset-0 rounded-lg border-2 flex items-center justify-center rotate-y-180 backface-hidden transition-all duration-300 ${card.isMatched ? 'bg-white border-green-400 ring-2 ring-green-100 shadow-inner' : 'bg-white border-indigo-100 shadow-sm'}`}>
                          <span className="text-2xl md:text-3xl">{card.value}</span>
                          {card.isMatched && (
                            <div className="absolute -top-1 -right-1 bg-green-500 text-white text-[7px] font-bold px-1.5 py-0.5 rounded-full shadow-md">OK</div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Win Modal Overlay */}
            <AnimatePresence>
              {gameState === 'won' && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-20 flex items-center justify-center backdrop-blur-md bg-white/40"
                >
                  <motion.div 
                    initial={{ scale: 0.8, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    className="bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-2xl text-center flex flex-col items-center gap-6 max-w-sm w-full mx-4 relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 w-full h-2 bg-indigo-600" />
                    <div className="w-20 h-20 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-2 rotate-12">
                      <Trophy className="w-10 h-10" />
                    </div>
                    <div>
                      <h2 className="text-3xl font-black tracking-tight text-slate-900 uppercase">MISSION ACCOMPLISHED</h2>
                      <p className="text-indigo-600 font-bold text-sm mt-1 uppercase italic tracking-widest">{nickname}</p>
                      <div className="flex gap-4 justify-center mt-4">
                        <div className="bg-slate-50 px-4 py-2 rounded-xl">
                          <p className="text-[10px] font-bold text-slate-400">TIME</p>
                          <p className="text-xl font-mono font-bold text-rose-500">{formatTime(timeElapsed)}</p>
                        </div>
                        <div className="bg-slate-50 px-4 py-2 rounded-xl">
                          <p className="text-[10px] font-bold text-slate-400">SCORE</p>
                          <p className="text-xl font-mono font-bold text-indigo-600">{score}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-3 w-full">
                      <button 
                        onClick={initGame}
                        className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black text-lg hover:bg-indigo-700 transition-all active:scale-95 shadow-xl shadow-indigo-100 flex items-center justify-center gap-2"
                      >
                        <RotateCcw className="w-5 h-5" />
                        PLAY AGAIN
                      </button>
                      <button 
                        onClick={() => setGameState('idle')}
                        className="w-full py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all"
                      >
                        BACK TO MENU
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Game Progress Footer (Visible while playing) */}
            {gameState === 'playing' && (
              <div className="h-12 flex items-center justify-between px-2 mt-8 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-indigo-600 animate-pulse"></span>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Combat Phase</span>
                </div>
                <div className="w-full max-w-md bg-slate-200 h-2 rounded-full mx-8 overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${(matches / PAIR_COUNT) * 100}%` }}
                    className="bg-indigo-600 h-full rounded-full"
                  />
                </div>
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-tighter">{PAIR_COUNT - matches} PAIRS LEFT</span>
              </div>
            )}
          </div>
        </main>
      </div>

      <style>{`
        .backface-hidden {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .preserve-3d {
          transform-style: preserve-3d;
        }
        .perspective-1000 {
          perspective: 1000px;
        }
        .rotate-y-180 {
          transform: rotateY(180deg);
        }
      `}</style>
    </div>
  );
}
