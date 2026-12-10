import React, { useState, useEffect, useRef } from 'react';
import { ref, set, get, onValue, update } from 'firebase/database';
import { db } from './firebase.js';
import {
  BOARD_TILES,
  CHANCE_CARDS,
  COMMUNITY_CARDS,
  GROUP_COLORS,
  TOKEN_OFFSETS,
  getTilePosition,
  formatINR,
  calculateRent,
  calculateNetWorth,
} from './gameData';

const PIP_MAP = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ value, size = 68 }) {
  const activePips = PIP_MAP[value] || [];
  const pipSize = Math.round(size * 0.2);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        padding: '8px',
        boxSizing: 'border-box',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gridTemplateRows: 'repeat(3, 1fr)',
        placeItems: 'center',
        border: '1px solid #d4d4d4',
        boxShadow:
          'inset 0 3px 5px rgba(255,255,255,0.95), inset 0 -4px 6px rgba(0,0,0,0.18), 0 4px 10px rgba(0,0,0,0.22)',
      }}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <div
          key={idx}
          style={{
            width: `${pipSize}px`,
            height: `${pipSize}px`,
            borderRadius: '50%',
            backgroundColor: activePips.includes(idx) ? '#111827' : 'transparent',
          }}
        />
      ))}
    </div>
  );
}

const DEFAULT_ROSTER = [
  { id: 1, name: 'Player 1', color: '#dc2626', pawn: '/red%20pawn.png', isAI: false },
  { id: 2, name: 'Player 2', color: '#2563eb', pawn: '/blue%20pawn.png', isAI: true },
  { id: 3, name: 'Player 3', color: '#16a34a', pawn: '/green%20pawn.png', isAI: true },
  { id: 4, name: 'Player 4', color: '#ca8a04', pawn: '/yellow%20pawn.png', isAI: true },
];

export default function App() {
  // Setup state
  const [setupTab, setSetupTab] = useState('local'); // 'local' | 'multiplayer'
  const [gameStarted, setGameStarted] = useState(false);
  const [playerCount, setPlayerCount] = useState(2);
  const [roster, setRoster] = useState(DEFAULT_ROSTER);
  const [gameMode, setGameMode] = useState('traditional'); // 'traditional' | 'timed'
  const [timeLimitMins, setTimeLimitMins] = useState(15);

  // Online Multiplayer state
  const [isOnline, setIsOnline] = useState(false);
  const [onlineName, setOnlineName] = useState('Player');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [lobbyPlayers, setLobbyPlayers] = useState([]);
  const [onlineError, setOnlineError] = useState('');
  const [remoteSyncVersion, setRemoteSyncVersion] = useState(0);

  const isRemoteUpdateRef = useRef(false);
  const lastAppliedUpdateRef = useRef(0);

  // Core game state (Single Source of Truth)
  const [players, setPlayers] = useState([]);
  const [properties, setProperties] = useState({}); // { [tileId]: { ownerId, houses, hotel, mortgaged } }
  const [turn, setTurn] = useState(0);
  const [turnNumber, setTurnNumber] = useState(1);
  const [dice, setDice] = useState([6, 4]);
  const [isRolling, setIsRolling] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [doublesCount, setDoublesCount] = useState(0);
  const [hasRolledThisTurn, setHasRolledThisTurn] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(900);

  // Modals & Notifications
  const [purchaseModal, setPurchaseModal] = useState(null); // { tile, playerId }
  const [cardModal, setCardModal] = useState(null); // { deck, card, playerId }
  const [selectedCardTileId, setSelectedCardTileId] = useState(null);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [logs, setLogs] = useState([]);
  const [winner, setWinner] = useState(null);
  const [activeTab, setActiveTab] = useState('properties'); // 'properties' | 'log' | 'inventory'

  // Trade form state
  const [tradeTargetId, setTradeTargetId] = useState(null);
  const [tradeOfferProps, setTradeOfferProps] = useState([]);
  const [tradeRequestProps, setTradeRequestProps] = useState([]);
  const [tradeOfferCash, setTradeOfferCash] = useState(0);
  const [tradeRequestCash, setTradeRequestCash] = useState(0);

  const toastTimeout = useRef(null);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    toastTimeout.current = setTimeout(() => setToast(null), 3500);
  };

  const addLog = (text) => {
    setLogs((prev) => [{ id: Date.now() + Math.random(), text }, ...prev.slice(0, 39)]);
  };

  const currentPlayer = players[turn] || null;
  const pendingAction = Boolean(purchaseModal || cardModal || winner);
  const isMyOnlineTurn = !isOnline || currentPlayer?.id === myPlayerId;

  // ==================== ONLINE MULTIPLAYER HANDLERS ====================
  const createOnlineRoom = async () => {
    setOnlineError('');
    const name = onlineName.trim() || 'Player 1';
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    const hostPlayer = {
      ...DEFAULT_ROSTER[0],
      name,
      isAI: false,
    };

    try {
      await set(ref(db, `rooms/${code}`), {
        status: 'lobby',
        hostId: 1,
        lobbyPlayers: [hostPlayer],
      });
      setRoomCode(code);
      setMyPlayerId(1);
      setIsHost(true);
      setIsOnline(true);
      setLobbyPlayers([hostPlayer]);
    } catch (err) {
      setOnlineError('Firebase कनेक्ट नहीं हुआ। कृपया firebase.js की सेटिंग चेक करें।');
    }
  };

  const joinOnlineRoom = async () => {
    setOnlineError('');
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) {
      setOnlineError('कृपया Room Code डालें।');
      return;
    }

    try {
      const roomRef = ref(db, `rooms/${code}`);
      const snapshot = await get(roomRef);
      if (!snapshot.exists()) {
        setOnlineError('यह Room Code मौजूद नहीं है।');
        return;
      }

      const data = snapshot.val();
      if (data.status === 'playing') {
        setOnlineError('यह गेम पहले ही शुरू हो चुका है।');
        return;
      }

      const currentLobby = data.lobbyPlayers || [];
      if (currentLobby.length >= 4) {
        setOnlineError('रूम फुल है (अधिकतम 4 प्लेयर)।');
        return;
      }

      const nextIndex = currentLobby.length;
      const newPlayer = {
        ...DEFAULT_ROSTER[nextIndex],
        name: onlineName.trim() || `Player ${nextIndex + 1}`,
        isAI: false,
      };

      const updatedLobby = [...currentLobby, newPlayer];
      await update(roomRef, { lobbyPlayers: updatedLobby });

      setRoomCode(code);
      setMyPlayerId(newPlayer.id);
      setIsHost(false);
      setIsOnline(true);
      setLobbyPlayers(updatedLobby);
    } catch (err) {
      setOnlineError('रूम जॉइन करने में समस्या आई। Firebase चेक करें।');
    }
  };

  const startOnlineGame = async () => {
    if (!isHost || !roomCode || lobbyPlayers.length < 2) return;
    const activePlayers = lobbyPlayers.map((p) => ({
      ...p,
      isAI: false,
      balance: 15000,
      position: 0,
      inJail: false,
      jailTurns: 0,
      jailFreeCards: 0,
      bankrupt: false,
    }));

    const initialGameState = {
      players: activePlayers,
      properties: {},
      turn: 0,
      turnNumber: 1,
      dice: [6, 4],
      hasRolledThisTurn: false,
      doublesCount: 0,
      purchaseModal: null,
      cardModal: null,
      winner: null,
      logs: [{ id: Date.now(), text: 'Online Game started! Each player receives ₹15,000.' }],
      updatedBy: 'system',
      updatedAt: Date.now(),
    };

    await update(ref(db, `rooms/${roomCode}`), {
      status: 'playing',
      gameState: initialGameState,
    });
  };

  const leaveOnlineRoom = () => {
    setIsOnline(false);
    setRoomCode('');
    setMyPlayerId(null);
    setIsHost(false);
    setLobbyPlayers([]);
    setGameStarted(false);
    setOnlineError('');
  };

  // Listen to Firebase Room updates
  useEffect(() => {
    if (!isOnline || !roomCode) return;
    const roomRef = ref(db, `rooms/${roomCode}`);

    const unsubscribe = onValue(roomRef, (snapshot) => {
      const data = snapshot.val();
      if (!data) return;

      if (data.lobbyPlayers) {
        setLobbyPlayers(data.lobbyPlayers);
      }

      if (data.status === 'playing' && data.gameState) {
        const gs = data.gameState;
        if (!gameStarted) {
          isRemoteUpdateRef.current = true;
          lastAppliedUpdateRef.current = gs.updatedAt || 0;
          setPlayers(gs.players || []);
          setProperties(gs.properties || {});
          setTurn(gs.turn ?? 0);
          setTurnNumber(gs.turnNumber ?? 1);
          setDice(gs.dice || [6, 4]);
          setHasRolledThisTurn(Boolean(gs.hasRolledThisTurn));
          setDoublesCount(gs.doublesCount ?? 0);
          setPurchaseModal(gs.purchaseModal || null);
          setCardModal(gs.cardModal || null);
          setWinner(gs.winner || null);
          setLogs(gs.logs || []);
          setGameStarted(true);
          setRemoteSyncVersion((v) => v + 1);
          return;
        }

        // Ignore our own echoed updates
        if (gs.updatedBy === myPlayerId) return;
        if (gs.updatedAt && gs.updatedAt === lastAppliedUpdateRef.current) return;

        lastAppliedUpdateRef.current = gs.updatedAt || Date.now();
        isRemoteUpdateRef.current = true;

        setPlayers(gs.players || []);
        setProperties(gs.properties || {});
        setTurn(gs.turn ?? 0);
        setTurnNumber(gs.turnNumber ?? 1);
        setDice(gs.dice || [6, 4]);
        setHasRolledThisTurn(Boolean(gs.hasRolledThisTurn));
        setDoublesCount(gs.doublesCount ?? 0);
        setPurchaseModal(gs.purchaseModal || null);
        setCardModal(gs.cardModal || null);
        setWinner(gs.winner || null);
        setLogs(gs.logs || []);
        setRemoteSyncVersion((v) => v + 1);
      }
    });

    return () => unsubscribe();
  }, [isOnline, roomCode, gameStarted, myPlayerId]);

  // Push local game state changes to Firebase in Online Mode
  useEffect(() => {
    if (!isOnline || !gameStarted || !roomCode || isRolling) return;
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    update(ref(db, `rooms/${roomCode}/gameState`), {
      players,
      properties,
      turn,
      turnNumber,
      dice,
      hasRolledThisTurn,
      doublesCount,
      purchaseModal: purchaseModal || null,
      cardModal: cardModal || null,
      logs,
      winner: winner || null,
      updatedBy: myPlayerId,
      updatedAt: Date.now(),
    });
  }, [
    players,
    properties,
    turn,
    turnNumber,
    dice,
    hasRolledThisTurn,
    doublesCount,
    purchaseModal,
    cardModal,
    logs,
    winner,
    isRolling,
    remoteSyncVersion,
  ]);

  // Start Local Game (100% Unchanged)
  const startGame = () => {
    setIsOnline(false);
    setRoomCode('');
    const activePlayers = roster.slice(0, playerCount).map((p) => ({
      ...p,
      balance: 15000,
      position: 0,
      inJail: false,
      jailTurns: 0,
      jailFreeCards: 0,
      bankrupt: false,
    }));
    setPlayers(activePlayers);
    setProperties({});
    setTurn(0);
    setTurnNumber(1);
    setDoublesCount(0);
    setHasRolledThisTurn(false);
    setPurchaseModal(null);
    setCardModal(null);
    setWinner(null);
    setSecondsLeft(timeLimitMins * 60);
    setLogs([{ id: Date.now(), text: 'Game started! Each player receives ₹15,000.' }]);
    setGameStarted(true);
  };

  // Timer for Time-Limited Mode
  useEffect(() => {
    if (!gameStarted || isOnline || gameMode !== 'timed' || winner) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          endGameByNetWorth();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [gameStarted, isOnline, gameMode, winner, players, properties]);

  const endGameByNetWorth = () => {
    const active = players.filter((p) => !p.bankrupt);
    if (active.length === 0) return;
    const sorted = [...active].sort(
      (a, b) => calculateNetWorth(b, properties) - calculateNetWorth(a, properties)
    );
    setWinner({ player: sorted[0], reason: 'Time expired — Highest Net Worth!' });
  };

  const checkWinner = (updatedPlayers) => {
    const active = updatedPlayers.filter((p) => !p.bankrupt);
    if (active.length === 1) {
      setWinner({ player: active[0], reason: 'Last financially active tycoon standing!' });
    }
  };

  const updatePlayerBalance = (playerId, delta) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, balance: p.balance + delta } : p))
    );
  };

  // Next Turn
  const nextTurn = () => {
    if (pendingAction || isRolling || isMoving || !isMyOnlineTurn) return;
    setHasRolledThisTurn(false);
    setDoublesCount(0);
    setPlayers((currPlayers) => {
      let nextIdx = (turn + 1) % currPlayers.length;
      let loops = 0;
      while (currPlayers[nextIdx]?.bankrupt && loops < currPlayers.length) {
        nextIdx = (nextIdx + 1) % currPlayers.length;
        loops += 1;
      }
      setTurn(nextIdx);
      if (nextIdx <= turn) setTurnNumber((n) => n + 1);
      return currPlayers;
    });
  };

  // Step-by-step animated pawn movement
  const movePlayer = (playerId, steps, diceTotal, isDoubles, onComplete) => {
    setIsMoving(true);
    let moved = 0;

    const stepInterval = setInterval(() => {
      moved += 1;
      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id !== playerId) return p;
          const nextPos = (p.position + 1) % 36;
          const passedStart = nextPos === 0;
          if (passedStart) {
            addLog(`${p.name} passed START and collected ₹2,000!`);
            showToast(`${p.name} collected ₹2,000 for passing START!`, 'success');
          }
          return {
            ...p,
            position: nextPos,
            balance: passedStart ? p.balance + 2000 : p.balance,
          };
        })
      );

      if (moved >= steps) {
        clearInterval(stepInterval);
        setTimeout(() => {
          setIsMoving(false);
          onComplete();
        }, 220);
      }
    }, 170);
  };

  // Handle landing after pawn reaches destination
  const handleTileLanding = (playerId, tileIndex, diceTotal) => {
    const tile = BOARD_TILES[tileIndex];
    const player = players.find((p) => p.id === playerId);
    if (!tile || !player) return;

    addLog(`${player.name} landed on ${tile.name}.`);

    if (tile.type === 'start' || tile.type === 'parking') {
      showToast(`${player.name} is resting on ${tile.name}.`, 'info');
      return;
    }

    if (tile.type === 'tax') {
      updatePlayerBalance(playerId, -tile.amount);
      addLog(`${player.name} paid ${formatINR(tile.amount)} for ${tile.name}.`);
      showToast(`${player.name} paid ${formatINR(tile.amount)} (${tile.name})`, 'warning');
      return;
    }

    if (tile.type === 'jail') {
      setPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, inJail: true, jailTurns: 0 } : p))
      );
      addLog(`${player.name} was sent to JAIL!`);
      showToast(`${player.name} is now in JAIL!`, 'danger');
      return;
    }

    if (tile.type === 'chance') {
      const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
      setCardModal({ deck: 'CHANCE', card, playerId });
      return;
    }

    if (tile.type === 'community') {
      const card = COMMUNITY_CARDS[Math.floor(Math.random() * COMMUNITY_CARDS.length)];
      setCardModal({ deck: 'COMMUNITY CHEST', card, playerId });
      return;
    }

    // Purchasable property: city, railway, utility
    const prop = properties[tile.id];
    if (!prop || prop.ownerId == null) {
      setPurchaseModal({ tile, playerId });
      return;
    }

    if (prop.ownerId === playerId) {
      showToast(`${player.name} landed on their own property (${tile.name}).`, 'info');
      return;
    }

    // Collect Rent
    if (prop.mortgaged) {
      showToast(`${tile.name} is mortgaged — no rent due.`, 'info');
      return;
    }

    const owner = players.find((p) => p.id === prop.ownerId);
    if (!owner || owner.bankrupt) return;

    const rent = Math.round(calculateRent(tile, prop, properties, diceTotal));
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id === playerId) return { ...p, balance: p.balance - rent };
        if (p.id === owner.id) return { ...p, balance: p.balance + rent };
        return p;
      })
    );
    addLog(`${player.name} paid ${formatINR(rent)} rent to ${owner.name} for ${tile.name}.`);
    showToast(`${player.name} paid ${formatINR(rent)} rent to ${owner.name}!`, 'warning');
  };

  // Roll Dice
  const rollDice = () => {
    if (!currentPlayer || isRolling || isMoving || pendingAction || hasRolledThisTurn || !isMyOnlineTurn) return;
    if (currentPlayer.bankrupt) return;

    setIsRolling(true);
    let ticks = 0;

    const interval = setInterval(() => {
      setDice([Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1]);
      ticks += 1;

      if (ticks >= 8) {
        clearInterval(interval);
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        const total = d1 + d2;
        const isDoubles = d1 === d2;

        setDice([d1, d2]);
        setIsRolling(false);

        // Jail handling
        if (currentPlayer.inJail) {
          if (isDoubles) {
            setPlayers((prev) =>
              prev.map((p) =>
                p.id === currentPlayer.id ? { ...p, inJail: false, jailTurns: 0 } : p
              )
            );
            addLog(`${currentPlayer.name} rolled doubles (${d1}+${d2}) and escaped Jail!`);
            showToast(`${currentPlayer.name} rolled doubles and left Jail!`, 'success');
          } else {
            const nextJailTurns = currentPlayer.jailTurns + 1;
            if (nextJailTurns >= 3) {
              setPlayers((prev) =>
                prev.map((p) =>
                  p.id === currentPlayer.id
                    ? { ...p, inJail: false, jailTurns: 0, balance: p.balance - 500 }
                    : p
                )
              );
              addLog(`${currentPlayer.name} paid ₹500 mandatory bail after 3 turns.`);
              showToast(`${currentPlayer.name} paid ₹500 bail and is free!`, 'warning');
            } else {
              setPlayers((prev) =>
                prev.map((p) =>
                  p.id === currentPlayer.id ? { ...p, jailTurns: nextJailTurns } : p
                )
              );
              addLog(`${currentPlayer.name} stayed in Jail (Attempt ${nextJailTurns}/3).`);
              setHasRolledThisTurn(true);
              return;
            }
          }
        }

        // 3 consecutive doubles -> Jail
        if (isDoubles && doublesCount + 1 >= 3) {
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === currentPlayer.id
                ? { ...p, position: 18, inJail: true, jailTurns: 0 }
                : p
            )
          );
          addLog(`${currentPlayer.name} rolled 3 consecutive doubles and went to JAIL!`);
          showToast('3 Doubles in a row! Go directly to Jail.', 'danger');
          setHasRolledThisTurn(true);
          return;
        }

        const targetPos = (currentPlayer.position + total) % 36;
        if (isDoubles) {
          setDoublesCount((c) => c + 1);
          setHasRolledThisTurn(false);
          addLog(`${currentPlayer.name} rolled doubles (${d1}+${d2})! Bonus turn earned.`);
        } else {
          setHasRolledThisTurn(true);
        }

        movePlayer(currentPlayer.id, total, total, isDoubles, () => {
          handleTileLanding(currentPlayer.id, targetPos, total);
        });
      }
    }, 60);
  };

  // Jail actions
  const payJailFine = () => {
    if (!currentPlayer || !currentPlayer.inJail || !isMyOnlineTurn) return;
    if (currentPlayer.balance < 500) {
      showToast('Insufficient balance to pay ₹500 bail.', 'danger');
      return;
    }
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, balance: p.balance - 500, inJail: false, jailTurns: 0 }
          : p
      )
    );
    addLog(`${currentPlayer.name} paid ₹500 bail and left Jail.`);
    showToast(`${currentPlayer.name} is out of Jail!`, 'success');
  };

  const useJailFreeCard = () => {
    if (!currentPlayer || !currentPlayer.inJail || currentPlayer.jailFreeCards <= 0 || !isMyOnlineTurn) return;
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === currentPlayer.id
          ? { ...p, jailFreeCards: p.jailFreeCards - 1, inJail: false, jailTurns: 0 }
          : p
      )
    );
    addLog(`${currentPlayer.name} used a Get Out of Jail Free card!`);
    showToast(`${currentPlayer.name} used Get Out of Jail Free!`, 'success');
  };

  // Purchase Property
  const purchaseProperty = () => {
    if (!purchaseModal || !isMyOnlineTurn) return;
    const { tile, playerId } = purchaseModal;
    const buyer = players.find((p) => p.id === playerId);
    if (!buyer) return;

    if (buyer.balance < tile.price) {
      showToast('Insufficient balance to purchase this property.', 'danger');
      return;
    }

    updatePlayerBalance(playerId, -tile.price);
    setProperties((prev) => ({
      ...prev,
      [tile.id]: { ownerId: playerId, houses: 0, hotel: false, mortgaged: false },
    }));
    addLog(`${buyer.name} purchased ${tile.name} for ${formatINR(tile.price)}.`);
    showToast(`${buyer.name} bought ${tile.name}!`, 'success');
    setPurchaseModal(null);
  };

  const declinePurchase = () => {
    if (!purchaseModal || !isMyOnlineTurn) return;
    const buyer = players.find((p) => p.id === purchaseModal.playerId);
    addLog(`${buyer?.name} left ${purchaseModal.tile.name} unowned.`);
    setPurchaseModal(null);
  };

  // Execute Chance / Community Chest Card
  const confirmCardModal = () => {
    if (!cardModal || !isMyOnlineTurn) return;
    const { card, playerId } = cardModal;
    const player = players.find((p) => p.id === playerId);
    setCardModal(null);
    if (!player) return;

    if (card.type === 'gain') {
      updatePlayerBalance(playerId, card.amount);
      addLog(`${player.name}: ${card.title} (+${formatINR(card.amount)}).`);
      showToast(`${player.name} received ${formatINR(card.amount)}!`, 'success');
    } else if (card.type === 'pay') {
      updatePlayerBalance(playerId, -card.amount);
      addLog(`${player.name}: ${card.title} (-${formatINR(card.amount)}).`);
      showToast(`${player.name} paid ${formatINR(card.amount)}.`, 'warning');
    } else if (card.type === 'birthday') {
      const others = players.filter((p) => p.id !== playerId && !p.bankrupt);
      const totalGain = others.length * card.amount;
      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id === playerId) return { ...p, balance: p.balance + totalGain };
          if (!p.bankrupt) return { ...p, balance: p.balance - card.amount };
          return p;
        })
      );
      addLog(`${player.name} collected ${formatINR(totalGain)} for their birthday!`);
      showToast(`${player.name} collected ${formatINR(totalGain)}!`, 'success');
    } else if (card.type === 'jailCard') {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId ? { ...p, jailFreeCards: p.jailFreeCards + 1 } : p
        )
      );
      addLog(`${player.name} received a Get Out of Jail Free card!`);
      showToast('Get Out of Jail Free card added to Inventory!', 'success');
    } else if (card.type === 'jail') {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId ? { ...p, position: 18, inJail: true, jailTurns: 0 } : p
        )
      );
      addLog(`${player.name} was sent directly to Jail!`);
      showToast(`${player.name} sent to Jail!`, 'danger');
    } else if (card.type === 'moveTo') {
      const steps = (card.target - player.position + 36) % 36 || 36;
      movePlayer(playerId, steps, 7, false, () => {
        handleTileLanding(playerId, card.target, 7);
      });
    } else if (card.type === 'moveRel') {
      const targetPos = (player.position + card.steps) % 36;
      movePlayer(playerId, card.steps, 7, false, () => {
        handleTileLanding(playerId, targetPos, 7);
      });
    }
  };

  // Property Development & Mortgage
  const buildHouse = (tileId) => {
    const tile = BOARD_TILES[tileId];
    const prop = properties[tileId];
    if (!currentPlayer || !isMyOnlineTurn || !prop || prop.ownerId !== currentPlayer.id || tile.type !== 'city') return;
    if (prop.mortgaged || prop.hotel || prop.houses >= 4) return;
    if (currentPlayer.balance < tile.houseCost) {
      showToast('Insufficient balance to build a house.', 'danger');
      return;
    }
    updatePlayerBalance(currentPlayer.id, -tile.houseCost);
    setProperties((prev) => ({
      ...prev,
      [tileId]: { ...prev[tileId], houses: prev[tileId].houses + 1 },
    }));
    addLog(`${currentPlayer.name} built House #${prop.houses + 1} on ${tile.name}.`);
    showToast(`House built on ${tile.name}!`, 'success');
  };

  const buildHotel = (tileId) => {
    const tile = BOARD_TILES[tileId];
    const prop = properties[tileId];
    if (!currentPlayer || !isMyOnlineTurn || !prop || prop.ownerId !== currentPlayer.id || tile.type !== 'city') return;
    if (prop.mortgaged || prop.hotel || prop.houses < 4) return;
    if (currentPlayer.balance < tile.hotelCost) {
      showToast('Insufficient balance to upgrade to a hotel.', 'danger');
      return;
    }
    updatePlayerBalance(currentPlayer.id, -tile.hotelCost);
    setProperties((prev) => ({
      ...prev,
      [tileId]: { ...prev[tileId], houses: 0, hotel: true },
    }));
    addLog(`${currentPlayer.name} upgraded ${tile.name} to a HOTEL!`);
    showToast(`Hotel constructed on ${tile.name}!`, 'success');
  };

  const toggleMortgage = (tileId) => {
    const tile = BOARD_TILES[tileId];
    const prop = properties[tileId];
    if (!currentPlayer || !isMyOnlineTurn || !prop || prop.ownerId !== currentPlayer.id) return;

    if (!prop.mortgaged) {
      const value = Math.round(tile.price * 0.5);
      updatePlayerBalance(currentPlayer.id, value);
      setProperties((prev) => ({
        ...prev,
        [tileId]: { ...prev[tileId], mortgaged: true, houses: 0, hotel: false },
      }));
      addLog(`${currentPlayer.name} mortgaged ${tile.name} for ${formatINR(value)}.`);
      showToast(`Mortgaged ${tile.name} (+${formatINR(value)})`, 'warning');
    } else {
      const redeemCost = Math.round(tile.price * 0.55);
      if (currentPlayer.balance < redeemCost) {
        showToast(`Need ${formatINR(redeemCost)} to unmortgage.`, 'danger');
        return;
      }
      updatePlayerBalance(currentPlayer.id, -redeemCost);
      setProperties((prev) => ({
        ...prev,
        [tileId]: { ...prev[tileId], mortgaged: false },
      }));
      addLog(`${currentPlayer.name} unmortgaged ${tile.name} for ${formatINR(redeemCost)}.`);
      showToast(`Unmortgaged ${tile.name}!`, 'success');
    }
  };

  // Bankruptcy
  const declareBankruptcy = (playerId) => {
    if (!isMyOnlineTurn) return;
    const target = players.find((p) => p.id === playerId);
    if (!target) return;
    const updatedPlayers = players.map((p) =>
      p.id === playerId ? { ...p, bankrupt: true, balance: 0 } : p
    );
    setPlayers(updatedPlayers);
    setProperties((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        if (next[k].ownerId === playerId) delete next[k];
      });
      return next;
    });
    addLog(`${target.name} declared BANKRUPTCY! Their properties returned to the bank.`);
    showToast(`${target.name} is Bankrupt!`, 'danger');
    checkWinner(updatedPlayers);
    if (currentPlayer?.id === playerId) {
      setHasRolledThisTurn(false);
      setTimeout(() => nextTurn(), 400);
    }
  };

  // Trading
  const executeTrade = () => {
    if (!currentPlayer || !isMyOnlineTurn || !tradeTargetId) return;
    const partner = players.find((p) => p.id === tradeTargetId);
    if (!partner) return;
    if (
      tradeOfferProps.length === 0 &&
      tradeRequestProps.length === 0 &&
      tradeOfferCash === 0 &&
      tradeRequestCash === 0
    ) {
      showToast('Select properties or cash to trade.', 'warning');
      return;
    }
    if (currentPlayer.balance < tradeOfferCash || partner.balance < tradeRequestCash) {
      showToast('Insufficient cash for this trade.', 'danger');
      return;
    }

    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id === currentPlayer.id)
          return { ...p, balance: p.balance - tradeOfferCash + tradeRequestCash };
        if (p.id === partner.id)
          return { ...p, balance: p.balance + tradeOfferCash - tradeRequestCash };
        return p;
      })
    );
    setProperties((prev) => {
      const next = { ...prev };
      tradeOfferProps.forEach((id) => {
        if (next[id]) next[id] = { ...next[id], ownerId: partner.id };
      });
      tradeRequestProps.forEach((id) => {
        if (next[id]) next[id] = { ...next[id], ownerId: currentPlayer.id };
      });
      return next;
    });

    addLog(`Trade completed between ${currentPlayer.name} and ${partner.name}!`);
    showToast('Trade successfully completed!', 'success');
    setTradeModalOpen(false);
    setTradeOfferProps([]);
    setTradeRequestProps([]);
    setTradeOfferCash(0);
    setTradeRequestCash(0);
  };

  // AI Automation (Local Game Only)
  useEffect(() => {
    if (!gameStarted || isOnline || !currentPlayer || !currentPlayer.isAI || winner) return;

    if (purchaseModal && purchaseModal.playerId === currentPlayer.id) {
      const t = setTimeout(() => {
        if (currentPlayer.balance >= purchaseModal.tile.price + 1000) {
          purchaseProperty();
        } else {
          declinePurchase();
        }
      }, 900);
      return () => clearTimeout(t);
    }

    if (cardModal && cardModal.playerId === currentPlayer.id) {
      const t = setTimeout(() => confirmCardModal(), 1100);
      return () => clearTimeout(t);
    }

    if (!isRolling && !isMoving && !pendingAction) {
      if (currentPlayer.balance < 0) {
        const t = setTimeout(() => declareBankruptcy(currentPlayer.id), 900);
        return () => clearTimeout(t);
      }
      if (!hasRolledThisTurn) {
        const t = setTimeout(() => {
          if (currentPlayer.inJail && currentPlayer.jailFreeCards > 0) {
            useJailFreeCard();
          } else if (currentPlayer.inJail && currentPlayer.balance >= 2000) {
            payJailFine();
          } else {
            rollDice();
          }
        }, 850);
        return () => clearTimeout(t);
      } else {
        const t = setTimeout(() => nextTurn(), 900);
        return () => clearTimeout(t);
      }
    }
  }, [
    gameStarted,
    isOnline,
    currentPlayer,
    purchaseModal,
    cardModal,
    isRolling,
    isMoving,
    hasRolledThisTurn,
    winner,
  ]);

  // Format timer
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // ==================== SETUP SCREEN ====================
  if (!gameStarted) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'linear-gradient(135deg, #1e293b 0%, #14532d 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          fontFamily: '"Segoe UI", system-ui, sans-serif',
        }}
      >
        <div
          style={{
            backgroundColor: '#faf6ee',
            borderRadius: '20px',
            padding: '32px',
            maxWidth: '520px',
            width: '100%',
            boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
            border: '3px solid #ca8a04',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#d97706', letterSpacing: '2px' }}>
              CLASSIC PROPERTY TRADING
            </div>
            <h1 style={{ margin: '6px 0', fontSize: '32px', color: '#1e293b' }}>
              BUSINESS INDIA
            </h1>
            <p style={{ margin: 0, color: '#475569', fontSize: '14px' }}>
              Starting Balance: ₹15,000 • Build Cities, Collect Rent, Rule India
            </p>
          </div>

          {/* Local vs Online Multiplayer Tab */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <button
              onClick={() => {
                setSetupTab('local');
                if (isOnline) leaveOnlineRoom();
              }}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '10px',
                border: setupTab === 'local' ? '2px solid #ca8a04' : '1px solid #cbd5e1',
                backgroundColor: setupTab === 'local' ? '#1e293b' : '#ffffff',
                color: setupTab === 'local' ? '#fbbf24' : '#475569',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              🏠 Local Game
            </button>
            <button
              onClick={() => setSetupTab('multiplayer')}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '10px',
                border: setupTab === 'multiplayer' ? '2px solid #ca8a04' : '1px solid #cbd5e1',
                backgroundColor: setupTab === 'multiplayer' ? '#1e293b' : '#ffffff',
                color: setupTab === 'multiplayer' ? '#fbbf24' : '#475569',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              🌐 Online Multiplayer
            </button>
          </div>

          {/* LOCAL GAME TAB (100% Unchanged) */}
          {setupTab === 'local' && (
            <>
              <div style={{ marginBottom: '18px' }}>
                <label style={{ fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '8px' }}>
                  Number of Players
                </label>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {[2, 3, 4].map((num) => (
                    <button
                      key={num}
                      onClick={() => setPlayerCount(num)}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '10px',
                        border: playerCount === num ? '2px solid #ca8a04' : '1px solid #cbd5e1',
                        backgroundColor: playerCount === num ? '#14532d' : '#ffffff',
                        color: playerCount === num ? '#ffffff' : '#1e293b',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {num} Players
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {roster.slice(0, playerCount).map((p, idx) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      backgroundColor: '#ffffff',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <img src={p.pawn} alt={p.name} style={{ width: '24px', height: '24px', objectFit: 'contain' }} />
                    <input
                      value={p.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRoster((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                        );
                      }}
                      style={{
                        flex: 1,
                        border: 'none',
                        outline: 'none',
                        fontWeight: 600,
                        fontSize: '14px',
                        color: '#1e293b',
                      }}
                    />
                    <button
                      onClick={() =>
                        setRoster((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, isAI: !item.isAI } : item))
                        )
                      }
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: p.isAI ? '#fef3c7' : '#dcfce7',
                        color: p.isAI ? '#92400e' : '#166534',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {p.isAI ? '🤖 AI' : '👤 Human'}
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ marginBottom: '22px' }}>
                <label style={{ fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '8px' }}>
                  Game Mode
                </label>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    onClick={() => setGameMode('traditional')}
                    style={{
                      flex: 1,
                      padding: '10px',
                      borderRadius: '10px',
                      border: gameMode === 'traditional' ? '2px solid #ca8a04' : '1px solid #cbd5e1',
                      backgroundColor: gameMode === 'traditional' ? '#1e293b' : '#ffffff',
                      color: gameMode === 'traditional' ? '#ffffff' : '#1e293b',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Traditional
                  </button>
                  <button
                    onClick={() => setGameMode('timed')}
                    style={{
                      flex: 1,
                      padding: '10px',
                      borderRadius: '10px',
                      border: gameMode === 'timed' ? '2px solid #ca8a04' : '1px solid #cbd5e1',
                      backgroundColor: gameMode === 'timed' ? '#1e293b' : '#ffffff',
                      color: gameMode === 'timed' ? '#ffffff' : '#1e293b',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Time-Limited
                  </button>
                </div>
                {gameMode === 'timed' && (
                  <div style={{ marginTop: '10px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: '#475569', fontWeight: 600 }}>Duration:</span>
                    {[10, 15, 20, 30].map((m) => (
                      <button
                        key={m}
                        onClick={() => setTimeLimitMins(m)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: timeLimitMins === m ? '#d97706' : '#fff',
                          color: timeLimitMins === m ? '#fff' : '#1e293b',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={startGame}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #d97706, #b45309)',
                  color: '#ffffff',
                  fontSize: '18px',
                  fontWeight: 800,
                  letterSpacing: '1px',
                  cursor: 'pointer',
                  boxShadow: '0 6px 16px rgba(180, 83, 9, 0.35)',
                }}
              >
                START GAME
              </button>
            </>
          )}

          {/* ONLINE MULTIPLAYER TAB */}
          {setupTab === 'multiplayer' && (
            <div>
              {!roomCode ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ fontWeight: 700, color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                      Your Name
                    </label>
                    <input
                      value={onlineName}
                      onChange={(e) => setOnlineName(e.target.value)}
                      placeholder="अपना नाम लिखें..."
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        fontSize: '14px',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <button
                    onClick={createOnlineRoom}
                    style={{
                      width: '100%',
                      padding: '13px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#14532d',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '15px',
                      cursor: 'pointer',
                    }}
                  >
                    ➕ Create New Room
                  </button>

                  <div style={{ textAlign: 'center', fontSize: '12px', color: '#64748b', fontWeight: 700 }}>
                    — OR JOIN FRIEND'S ROOM —
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Enter Room Code (e.g. AB12C)"
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        fontSize: '14px',
                        fontWeight: 700,
                        letterSpacing: '1px',
                      }}
                    />
                    <button
                      onClick={joinOnlineRoom}
                      style={{
                        padding: '10px 18px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: '#d97706',
                        color: '#ffffff',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Join
                    </button>
                  </div>

                  {onlineError && (
                    <div style={{ color: '#dc2626', fontSize: '13px', fontWeight: 700, textAlign: 'center' }}>
                      {onlineError}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div
                    style={{
                      backgroundColor: '#1e293b',
                      color: '#ffffff',
                      padding: '14px',
                      borderRadius: '12px',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '12px', color: '#cbd5e1' }}>SHARE THIS ROOM CODE</div>
                    <div style={{ fontSize: '28px', fontWeight: 900, color: '#fbbf24', letterSpacing: '4px', marginTop: '4px' }}>
                      {roomCode}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>
                      Players Joined ({lobbyPlayers.length}/4)
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {lobbyPlayers.map((p) => (
                        <div
                          key={p.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            backgroundColor: '#ffffff',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          <img src={p.pawn} alt={p.name} style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                          <strong style={{ color: p.color, flex: 1 }}>
                            {p.name} {p.id === myPlayerId ? '(You)' : ''}
                          </strong>
                          <span style={{ fontSize: '12px', color: '#15803d', fontWeight: 700 }}>Ready</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isHost ? (
                    <button
                      onClick={startOnlineGame}
                      disabled={lobbyPlayers.length < 2}
                      style={{
                        width: '100%',
                        padding: '14px',
                        borderRadius: '12px',
                        border: 'none',
                        background:
                          lobbyPlayers.length < 2
                            ? '#94a3b8'
                            : 'linear-gradient(135deg, #d97706, #b45309)',
                        color: '#ffffff',
                        fontSize: '16px',
                        fontWeight: 800,
                        cursor: lobbyPlayers.length < 2 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {lobbyPlayers.length < 2
                        ? 'Waiting for at least 1 friend...'
                        : 'START ONLINE GAME'}
                    </button>
                  ) : (
                    <div style={{ textAlign: 'center', fontWeight: 700, color: '#475569', padding: '10px' }}>
                      ⏳ Waiting for Host to start the game...
                    </div>
                  )}

                  <button
                    onClick={leaveOnlineRoom}
                    style={{
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#dc2626',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Leave Room
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== MAIN GAMEPLAY INTERFACE ====================
  const currentPlayerProps = Object.entries(properties).filter(
    ([, p]) => p.ownerId === currentPlayer?.id
  );
  const selectedTile = selectedCardTileId != null ? BOARD_TILES[selectedCardTileId] : null;
  const selectedProp = selectedCardTileId != null ? properties[selectedCardTileId] : null;

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f5efe2',
        fontFamily: '"Segoe UI", system-ui, sans-serif',
        color: '#1e293b',
        padding: '14px',
        boxSizing: 'border-box',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          maxWidth: '1280px',
          margin: '0 auto 14px',
          backgroundColor: '#1e293b',
          color: '#faf6ee',
          borderRadius: '14px',
          padding: '12px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          borderBottom: '3px solid #ca8a04',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '20px', fontWeight: 800, color: '#fbbf24' }}>BUSINESS INDIA</span>
          <span style={{ fontSize: '13px', backgroundColor: '#334155', padding: '4px 10px', borderRadius: '20px' }}>
            Turn #{turnNumber}
          </span>
          {isOnline && (
            <span style={{ fontSize: '13px', backgroundColor: '#15803d', padding: '4px 10px', borderRadius: '20px', fontWeight: 700 }}>
              🌐 Room: {roomCode}
            </span>
          )}
          {!isOnline && gameMode === 'timed' && (
            <span style={{ fontSize: '13px', backgroundColor: '#b45309', padding: '4px 10px', borderRadius: '20px', fontWeight: 700 }}>
              ⏱ {formatTime(secondsLeft)}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => {
              const other = players.find((p) => p.id !== currentPlayer.id && !p.bankrupt);
              setTradeTargetId(other ? other.id : null);
              setTradeModalOpen(true);
            }}
            disabled={pendingAction || currentPlayer?.isAI || !isMyOnlineTurn}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: '1px solid #fbbf24',
              backgroundColor: 'transparent',
              color: '#fbbf24',
              fontWeight: 700,
              cursor: !isMyOnlineTurn ? 'not-allowed' : 'pointer',
              opacity: !isMyOnlineTurn ? 0.5 : 1,
            }}
          >
            🤝 Trade
          </button>
          <button
            onClick={() => (isOnline ? leaveOnlineRoom() : setGameStarted(false))}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#475569',
              color: '#ffffff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isOnline ? 'Leave Room' : 'New Game'}
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            padding: '12px 22px',
            borderRadius: '10px',
            fontWeight: 700,
            color: '#ffffff',
            backgroundColor:
              toast.type === 'success'
                ? '#15803d'
                : toast.type === 'danger'
                ? '#dc2626'
                : toast.type === 'warning'
                ? '#d97706'
                : '#1e293b',
            boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Main Responsive Grid */}
      <div
        style={{
          maxWidth: '1280px',
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          alignItems: 'start',
        }}
      >
        {/* LEFT: Existing Working Board + Ownership Dots + Pawns */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '580px',
              boxShadow: '0 14px 32px rgba(0,0,0,0.28)',
              borderRadius: '8px',
              overflow: 'hidden',
              border: '3px solid #1e293b',
            }}
          >
            <img
              src="/BUSINESS%20BOARD.png"
              alt="Business India Board"
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />

            {/* Ownership & Development Markers on Board */}
            {Object.entries(properties).map(([tileId, prop]) => {
              const owner = players.find((p) => p.id === prop.ownerId);
              if (!owner) return null;
              const { x, y } = getTilePosition(Number(tileId));
              return (
                <div
                  key={`own-${tileId}`}
                  title={`${BOARD_TILES[tileId].name} — Owned by ${owner.name}`}
                  style={{
                    position: 'absolute',
                    left: `${x}%`,
                    top: `${y}%`,
                    transform: 'translate(-50%, -50%)',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: owner.color,
                    border: '2px solid #ffffff',
                    opacity: prop.mortgaged ? 0.45 : 0.9,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    color: '#fff',
                    fontWeight: 800,
                    pointerEvents: 'none',
                    zIndex: 2,
                  }}
                >
                  {prop.hotel ? 'H' : prop.houses > 0 ? prop.houses : ''}
                </div>
              );
            })}

            {/* 4 Moving Pawn Images (Preserved Logic) */}
            {players.map((player, idx) => {
              if (player.bankrupt) return null;
              const { x, y } = getTilePosition(player.position);
              const { dx, dy } = TOKEN_OFFSETS[idx];
              return (
                <img
                  key={player.id}
                  src={player.pawn}
                  alt={player.name}
                  title={player.name}
                  style={{
                    position: 'absolute',
                    left: `${x + dx}%`,
                    top: `${y + dy}%`,
                    transform: 'translate(-50%, -65%)',
                    width: '5.5%',
                    height: 'auto',
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.7))',
                    transition: 'left 0.16s linear, top 0.16s linear',
                    pointerEvents: 'none',
                    zIndex: idx === turn ? 10 : 5,
                  }}
                />
              );
            })}
          </div>

          {/* Dice & Turn Controls */}
          <div
            style={{
              width: '100%',
              maxWidth: '580px',
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '16px',
              boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
              border: `2px solid ${currentPlayer?.color || '#ca8a04'}`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              boxSizing: 'border-box',
            }}
          >
            <div>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 700 }}>CURRENT TURN</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: currentPlayer?.color }}>
                {currentPlayer?.name} {currentPlayer?.isAI ? '(AI)' : ''}
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#14532d' }}>
                Balance: {formatINR(currentPlayer?.balance)}
              </div>
              {isOnline && !isMyOnlineTurn && (
                <div style={{ fontSize: '12px', color: '#d97706', fontWeight: 700, marginTop: '4px' }}>
                  ⏳ Waiting for {currentPlayer?.name}...
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <Die value={dice[0]} size={58} />
              <Die value={dice[1]} size={58} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '140px' }}>
              {currentPlayer?.inJail && !hasRolledThisTurn && !currentPlayer.isAI && isMyOnlineTurn && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={payJailFine}
                    style={{
                      flex: 1,
                      padding: '6px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#dc2626',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    Pay ₹500
                  </button>
                  {currentPlayer.jailFreeCards > 0 && (
                    <button
                      onClick={useJailFreeCard}
                      style={{
                        flex: 1,
                        padding: '6px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: '#15803d',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      Use Card
                    </button>
                  )}
                </div>
              )}

              {currentPlayer?.balance < 0 && !currentPlayer.isAI && isMyOnlineTurn ? (
                <button
                  onClick={() => declareBankruptcy(currentPlayer.id)}
                  style={{
                    padding: '10px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: '#fff',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Declare Bankruptcy
                </button>
              ) : !hasRolledThisTurn ? (
                <button
                  onClick={rollDice}
                  disabled={isRolling || isMoving || pendingAction || currentPlayer?.isAI || !isMyOnlineTurn}
                  style={{
                    padding: '12px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #d97706, #b45309)',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '16px',
                    cursor: isRolling || isMoving || pendingAction || !isMyOnlineTurn ? 'not-allowed' : 'pointer',
                    opacity: isRolling || isMoving || pendingAction || !isMyOnlineTurn ? 0.6 : 1,
                  }}
                >
                  {isRolling ? 'Rolling...' : isMoving ? 'Moving...' : '🎲 ROLL DICE'}
                </button>
              ) : (
                <button
                  onClick={nextTurn}
                  disabled={pendingAction || currentPlayer?.isAI || !isMyOnlineTurn}
                  style={{
                    padding: '12px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#14532d',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '15px',
                    cursor: pendingAction || !isMyOnlineTurn ? 'not-allowed' : 'pointer',
                    opacity: pendingAction || !isMyOnlineTurn ? 0.6 : 1,
                  }}
                >
                  END TURN ➔
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Dashboard, Property Cards, Inventory & Activity Log */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Player Standings Dashboard */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '16px',
              boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
            }}
          >
            <h3 style={{ margin: '0 0 12px', fontSize: '16px', color: '#1e293b' }}>
              Player Standings
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {players.map((p, idx) => {
                const propCount = Object.values(properties).filter((pr) => pr.ownerId === p.id).length;
                const isTurn = idx === turn;
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: isTurn ? `2px solid ${p.color}` : '1px solid #e2e8f0',
                      backgroundColor: p.bankrupt ? '#f1f5f9' : isTurn ? '#fffbeb' : '#ffffff',
                      opacity: p.bankrupt ? 0.55 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src={p.pawn} alt={p.name} style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                        <strong style={{ color: p.color, fontSize: '14px' }}>
                          {p.name} {isOnline && p.id === myPlayerId ? '(You)' : ''}
                        </strong>
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
                        {p.bankrupt ? 'BANKRUPT' : p.inJail ? '🔒 JAIL' : `🏠 ${propCount}`}
                      </span>
                    </div>
                    <div style={{ marginTop: '6px', display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span>Cash: <strong>{formatINR(p.balance)}</strong></span>
                      <span style={{ color: '#64748b' }}>Net: {formatINR(calculateNetWorth(p, properties))}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabs: My Properties / Inventory / Activity Log */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '16px',
              boxShadow: '0 6px 18px rgba(0,0,0,0.08)',
              minHeight: '340px',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
              {[
                { key: 'properties', label: `My Properties (${currentPlayerProps.length})` },
                { key: 'inventory', label: `Inventory (${currentPlayer?.jailFreeCards || 0})` },
                { key: 'log', label: 'Activity Log' },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: activeTab === t.key ? '#1e293b' : '#f1f5f9',
                    color: activeTab === t.key ? '#ffffff' : '#475569',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'properties' && (
              <div>
                {currentPlayerProps.length === 0 ? (
                  <p style={{ color: '#64748b', fontSize: '14px', textAlign: 'center', marginTop: '40px' }}>
                    {currentPlayer?.name} does not own any properties yet. Roll the dice and buy cities!
                  </p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '10px' }}>
                    {currentPlayerProps.map(([tileId, prop]) => {
                      const tile = BOARD_TILES[Number(tileId)];
                      const currentRent = Math.round(calculateRent(tile, prop, properties, 7));
                      return (
                        <div
                          key={tileId}
                          onClick={() => setSelectedCardTileId(Number(tileId))}
                          style={{
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            overflow: 'hidden',
                            cursor: 'pointer',
                            backgroundColor: prop.mortgaged ? '#f1f5f9' : '#faf6ee',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                          }}
                        >
                          <div
                            style={{
                              backgroundColor: GROUP_COLORS[tile.group] || '#334155',
                              color: '#ffffff',
                              padding: '6px 8px',
                              fontWeight: 800,
                              fontSize: '13px',
                              textAlign: 'center',
                            }}
                          >
                            {tile.name}
                          </div>
                          <div style={{ padding: '8px', fontSize: '12px', lineHeight: 1.5 }}>
                            <div>Price: <strong>{formatINR(tile.price)}</strong></div>
                            <div>Rent: <strong>{formatINR(currentRent)}</strong></div>
                            <div style={{ color: '#15803d', fontWeight: 700 }}>
                              {prop.mortgaged
                                ? 'MORTGAGED'
                                : prop.hotel
                                ? '🏨 1 Hotel'
                                : `🏠 Houses: ${prop.houses}`}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'inventory' && (
              <div style={{ fontSize: '14px', color: '#334155' }}>
                <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#faf6ee', border: '1px solid #e2e8f0' }}>
                  <strong>Get Out of Jail Free Cards:</strong> {currentPlayer?.jailFreeCards || 0}
                  <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#64748b' }}>
                    Collected from Community Chest. Use automatically or manually when in Jail.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'log' && (
              <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {logs.map((l) => (
                  <div
                    key={l.id}
                    style={{
                      fontSize: '13px',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      backgroundColor: '#f8fafc',
                      borderLeft: '3px solid #ca8a04',
                    }}
                  >
                    {l.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==================== CITY PURCHASE POPUP ==================== */}
      {purchaseModal && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <div
              style={{
                backgroundColor: GROUP_COLORS[purchaseModal.tile.group] || '#1e293b',
                color: '#ffffff',
                padding: '14px',
                borderRadius: '12px 12px 0 0',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '11px', letterSpacing: '1.5px', opacity: 0.9 }}>
                CITY AVAILABLE FOR PURCHASE
              </div>
              <h2 style={{ margin: '4px 0 0', fontSize: '26px' }}>
                {purchaseModal.tile.name.toUpperCase()}
              </h2>
            </div>
            <div style={{ padding: '20px', textAlign: 'center' }}>
              <p style={{ margin: '0 0 14px', color: '#475569', fontSize: '14px' }}>
                {purchaseModal.tile.description}
              </p>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-around',
                  backgroundColor: '#faf6ee',
                  padding: '12px',
                  borderRadius: '10px',
                  marginBottom: '18px',
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Purchase Price</div>
                  <strong style={{ fontSize: '18px', color: '#14532d' }}>
                    {formatINR(purchaseModal.tile.price)}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Base Rent</div>
                  <strong style={{ fontSize: '18px', color: '#b45309' }}>
                    {formatINR(purchaseModal.tile.baseRent)}
                  </strong>
                </div>
              </div>
              {isMyOnlineTurn ? (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    onClick={purchaseProperty}
                    style={{
                      flex: 1,
                      padding: '12px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#15803d',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '15px',
                      cursor: 'pointer',
                    }}
                  >
                    BUY {formatINR(purchaseModal.tile.price)}
                  </button>
                  <button
                    onClick={declinePurchase}
                    style={{
                      flex: 1,
                      padding: '12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#475569',
                      fontWeight: 700,
                      fontSize: '15px',
                      cursor: 'pointer',
                    }}
                  >
                    LEAVE
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: '13px', fontWeight: 700, color: '#d97706', margin: 0 }}>
                  ⏳ Waiting for {currentPlayer?.name} to decide...
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== CHANCE / COMMUNITY CHEST POPUP ==================== */}
      {cardModal && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <div
              style={{
                backgroundColor: cardModal.deck === 'CHANCE' ? '#d97706' : '#1e3a8a',
                color: '#ffffff',
                padding: '14px',
                borderRadius: '12px 12px 0 0',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '12px', letterSpacing: '2px', fontWeight: 700 }}>
                {cardModal.deck}
              </div>
              <h2 style={{ margin: '4px 0 0', fontSize: '22px' }}>{cardModal.card.title}</h2>
            </div>
            <div style={{ padding: '22px', textAlign: 'center' }}>
              <p style={{ fontSize: '16px', color: '#1e293b', margin: '0 0 20px' }}>
                {cardModal.card.text}
              </p>
              {isMyOnlineTurn ? (
                <button
                  onClick={confirmCardModal}
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#1e293b',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '15px',
                    cursor: 'pointer',
                  }}
                >
                  CONTINUE
                </button>
              ) : (
                <p style={{ fontSize: '13px', fontWeight: 700, color: '#d97706', margin: 0 }}>
                  ⏳ Waiting for {currentPlayer?.name}...
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PROPERTY DETAIL / BUILD MODAL ==================== */}
      {selectedTile && selectedProp && (
        <div style={modalOverlayStyle} onClick={() => setSelectedCardTileId(null)}>
          <div style={modalCardStyle} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                backgroundColor: GROUP_COLORS[selectedTile.group] || '#334155',
                color: '#ffffff',
                padding: '14px',
                borderRadius: '12px 12px 0 0',
                textAlign: 'center',
              }}
            >
              <h2 style={{ margin: 0 }}>{selectedTile.name}</h2>
              <div style={{ fontSize: '12px', opacity: 0.9 }}>
                Group: {selectedTile.group?.toUpperCase()}
              </div>
            </div>
            <div style={{ padding: '18px', fontSize: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                <div>Purchase Price: <strong>{formatINR(selectedTile.price)}</strong></div>
                <div>Base Rent: <strong>{formatINR(selectedTile.baseRent)}</strong></div>
                {selectedTile.type === 'city' && (
                  <>
                    <div>House Cost: <strong>{formatINR(selectedTile.houseCost)}</strong></div>
                    <div>Hotel Cost: <strong>{formatINR(selectedTile.hotelCost)}</strong></div>
                    <div>Houses: <strong>{selectedProp.houses} / 4</strong></div>
                    <div>Hotel: <strong>{selectedProp.hotel ? 'Yes' : 'No'}</strong></div>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {isMyOnlineTurn && selectedTile.type === 'city' && !selectedProp.mortgaged && !selectedProp.hotel && selectedProp.houses < 4 && (
                  <button
                    onClick={() => buildHouse(selectedTile.id)}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#15803d',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🏠 Build House ({formatINR(selectedTile.houseCost)})
                  </button>
                )}

                {isMyOnlineTurn && selectedTile.type === 'city' && !selectedProp.mortgaged && !selectedProp.hotel && selectedProp.houses === 4 && (
                  <button
                    onClick={() => buildHotel(selectedTile.id)}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#b45309',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    🏨 Upgrade to Hotel ({formatINR(selectedTile.hotelCost)})
                  </button>
                )}

                {isMyOnlineTurn && (
                  <button
                    onClick={() => toggleMortgage(selectedTile.id)}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#f8fafc',
                      color: '#1e293b',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {selectedProp.mortgaged
                      ? `Unmortgage (${formatINR(Math.round(selectedTile.price * 0.55))})`
                      : `Mortgage (+${formatINR(Math.round(selectedTile.price * 0.5))})`}
                  </button>
                )}

                <button
                  onClick={() => setSelectedCardTileId(null)}
                  style={{
                    padding: '8px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#e2e8f0',
                    color: '#334155',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TRADE MODAL ==================== */}
      {tradeModalOpen && currentPlayer && (
        <div style={modalOverlayStyle} onClick={() => setTradeModalOpen(false)}>
          <div style={{ ...modalCardStyle, maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ backgroundColor: '#1e293b', color: '#fff', padding: '14px', borderRadius: '12px 12px 0 0' }}>
              <h3 style={{ margin: 0 }}>🤝 Property Trade</h3>
            </div>
            <div style={{ padding: '16px', fontSize: '13px' }}>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontWeight: 700, marginRight: '8px' }}>Trade With:</label>
                <select
                  value={tradeTargetId || ''}
                  onChange={(e) => {
                    setTradeTargetId(Number(e.target.value));
                    setTradeRequestProps([]);
                  }}
                  style={{ padding: '6px', borderRadius: '6px' }}
                >
                  {players
                    .filter((p) => p.id !== currentPlayer.id && !p.bankrupt)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatINR(p.balance)})
                      </option>
                    ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <strong>You Offer ({currentPlayer.name})</strong>
                  <div style={{ maxHeight: '120px', overflowY: 'auto', margin: '6px 0' }}>
                    {currentPlayerProps.map(([id]) => (
                      <label key={id} style={{ display: 'block', marginBottom: '4px' }}>
                        <input
                          type="checkbox"
                          checked={tradeOfferProps.includes(Number(id))}
                          onChange={(e) =>
                            setTradeOfferProps((prev) =>
                              e.target.checked ? [...prev, Number(id)] : prev.filter((x) => x !== Number(id))
                            )
                          }
                        />{' '}
                        {BOARD_TILES[id].name}
                      </label>
                    ))}
                  </div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Cash ₹"
                    value={tradeOfferCash}
                    onChange={(e) => setTradeOfferCash(Math.max(0, Number(e.target.value)))}
                    style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <strong>You Request</strong>
                  <div style={{ maxHeight: '120px', overflowY: 'auto', margin: '6px 0' }}>
                    {Object.entries(properties)
                      .filter(([, pr]) => pr.ownerId === tradeTargetId)
                      .map(([id]) => (
                        <label key={id} style={{ display: 'block', marginBottom: '4px' }}>
                          <input
                            type="checkbox"
                            checked={tradeRequestProps.includes(Number(id))}
                            onChange={(e) =>
                              setTradeRequestProps((prev) =>
                                e.target.checked ? [...prev, Number(id)] : prev.filter((x) => x !== Number(id))
                              )
                            }
                          />{' '}
                          {BOARD_TILES[id].name}
                        </label>
                      ))}
                  </div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Cash ₹"
                    value={tradeRequestCash}
                    onChange={(e) => setTradeRequestCash(Math.max(0, Number(e.target.value)))}
                    style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={executeTrade}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#15803d',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Confirm Trade
                </button>
                <button
                  onClick={() => setTradeModalOpen(false)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== WINNER MODAL ==================== */}
      {winner && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <div style={{ backgroundColor: '#14532d', color: '#fbbf24', padding: '20px', borderRadius: '12px 12px 0 0', textAlign: 'center' }}>
              <h2 style={{ margin: 0 }}>🏆 VICTORY!</h2>
            </div>
            <div style={{ padding: '24px', textAlign: 'center' }}>
              <h3 style={{ margin: '0 0 8px', color: winner.player.color, fontSize: '26px' }}>
                {winner.player.name} Wins!
              </h3>
              <p style={{ color: '#475569', marginBottom: '20px' }}>{winner.reason}</p>
              <button
                onClick={() => (isOnline ? leaveOnlineRoom() : setGameStarted(false))}
                style={{
                  padding: '12px 24px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#d97706',
                  color: '#fff',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(15, 23, 42, 0.65)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 999,
  padding: '16px',
};

const modalCardStyle = {
  backgroundColor: '#ffffff',
  borderRadius: '14px',
  width: '100%',
  maxWidth: '400px',
  boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
  overflow: 'hidden',
};