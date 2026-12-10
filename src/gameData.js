// Exact (x%, y%) coordinates calibrated to your edited 1024x1024 BUSINESS BOARD
// Starts at START (bottom-left, index 0) and moves anti-clockwise
export const getTilePosition = (index) => {
  // 7 middle columns (left to right)
  const colX = [20.4, 30.3, 40.1, 50.0, 59.9, 69.7, 79.6];
  // 9 middle rows (top to bottom)
  const rowY = [19.8, 27.3, 34.9, 42.4, 50.0, 57.6, 65.1, 72.7, 80.2];

  if (index === 0) return { x: 9.6, y: 90.2 }; // START (bottom-left)
  if (index >= 1 && index <= 7) return { x: colX[index - 1], y: 90.2 }; // Bottom row
  if (index === 8) return { x: 90.4, y: 90.2 }; // CHANCE (bottom-right)
  if (index >= 9 && index <= 17) return { x: 90.4, y: rowY[17 - index] }; // Right column (bottom to top)
  if (index === 18) return { x: 90.4, y: 9.8 }; // GO TO JAIL (top-right)
  if (index >= 19 && index <= 25) return { x: colX[25 - index], y: 9.8 }; // Top row (right to left)
  if (index === 26) return { x: 9.6, y: 9.8 }; // FREE PARKING (top-left)
  return { x: 9.6, y: rowY[index - 27] }; // Left column (top to bottom)
};

// Tight offsets so all 4 pawns stay cleanly inside each tile
export const TOKEN_OFFSETS = [
  { dx: -1.0, dy: -0.8 },
  { dx: 1.0, dy: -0.8 },
  { dx: -1.0, dy: 0.8 },
  { dx: 1.0, dy: 0.8 },
];

export const GROUP_COLORS = {
  brown: '#9a5b25',
  lightblue: '#0284c7',
  pink: '#db2777',
  orange: '#ea580c',
  red: '#dc2626',
  yellow: '#ca8a04',
  green: '#15803d',
  darkblue: '#1e3a8a',
  railway: '#334155',
  utility: '#0f766e',
};

// 36 Tiles synced 1-to-1 with your edited BUSINESS BOARD
export const BOARD_TILES = [
  // Bottom Row (Left -> Right)
  { id: 0, name: 'START', type: 'start', description: 'Collect ₹2,000 every time you pass or land here.' },
  { id: 1, name: 'Vadodara', type: 'city', group: 'pink', price: 1400, baseRent: 140, houseCost: 700, hotelCost: 1400, description: 'Cultural capital of Gujarat with thriving industry.' },
  { id: 2, name: 'Nashik', type: 'city', group: 'orange', price: 1400, baseRent: 140, houseCost: 700, hotelCost: 1400, description: 'Wine capital of India and major industrial hub.' },
  { id: 3, name: 'Income Tax', type: 'tax', amount: 1500, description: 'Pay ₹1,500 Income Tax to the bank.' },
  { id: 4, name: 'Treasure', type: 'community', description: 'Draw a Community Chest card.' },
  { id: 5, name: 'Luxury Tax', type: 'tax', amount: 1000, description: 'Pay ₹1,000 Luxury Tax to the bank.' },
  { id: 6, name: 'Water Ways', type: 'railway', group: 'railway', price: 15000, baseRent: 1500, description: 'Premium maritime network. Rent scales with every transit hub you own.' },
  { id: 7, name: 'Chandigarh', type: 'city', group: 'green', price: 1400, baseRent: 140, houseCost: 700, hotelCost: 1400, description: 'India’s cleanest planned city and commercial hub.' },
  { id: 8, name: 'Chance', type: 'chance', description: 'Draw a Chance card and test your luck!' },

  // Right Column (Bottom -> Top)
  { id: 9, name: 'Nagpur', type: 'city', group: 'orange', price: 3400, baseRent: 340, houseCost: 1500, hotelCost: 3000, description: 'Zero Mile Centre of India and major logistics hub.' },
  { id: 10, name: 'Pune', type: 'city', group: 'orange', price: 3200, baseRent: 320, houseCost: 1500, hotelCost: 3000, description: 'IT, education, and automotive powerhouse of Maharashtra.' },
  { id: 11, name: 'Railway Station', type: 'railway', group: 'railway', price: 2000, baseRent: 250, description: 'Indian Railways hub. Rent increases with every transit hub you own.' },
  { id: 12, name: 'Shimla', type: 'city', group: 'green', price: 3200, baseRent: 320, houseCost: 1600, hotelCost: 3200, description: 'Queen of Hills with booming hospitality tourism.' },
  { id: 13, name: 'Kochi', type: 'city', group: 'green', price: 3000, baseRent: 300, houseCost: 1500, hotelCost: 3000, description: 'Major Arabian Sea port and spice trading centre.' },
  { id: 14, name: 'Goa', type: 'city', group: 'green', price: 3000, baseRent: 300, houseCost: 1500, hotelCost: 3000, description: 'Premier beach destination with high resort yields.' },
  { id: 15, name: 'Electricity Board', type: 'utility', group: 'utility', price: 1500, baseRent: 150, description: 'Rent is 40× dice roll (100× if both utilities owned).' },
  { id: 16, name: 'New Delhi', type: 'city', group: 'darkblue', price: 2800, baseRent: 280, houseCost: 1500, hotelCost: 3000, description: 'The capital heart of India with prime real estate.' },
  { id: 17, name: 'Srinagar', type: 'city', group: 'darkblue', price: 2800, baseRent: 280, houseCost: 1500, hotelCost: 3000, description: 'Scenic summer capital famous for Dal Lake tourism.' },

  // Top Row (Right -> Left)
  { id: 18, name: 'Go To Jail', type: 'jail', description: 'You are in Jail! Pay ₹500, roll doubles, or use a card.' },
  { id: 19, name: 'Mumbai', type: 'city', group: 'yellow', price: 2600, baseRent: 260, houseCost: 1300, hotelCost: 2600, description: 'Financial capital of India and Bollywood’s home.' },
  { id: 20, name: 'Air Ways', type: 'railway', group: 'railway', price: 11000, baseRent: 1100, description: 'National aviation network. Rent scales with every transit hub you own.' },
  { id: 21, name: 'Kolkata', type: 'city', group: 'yellow', price: 2600, baseRent: 260, houseCost: 1300, hotelCost: 2600, description: 'City of Joy, cultural and commercial centre of the East.' },
  { id: 22, name: 'Chance', type: 'chance', description: 'Draw a Chance card and test your luck!' },
  { id: 23, name: 'Chennai', type: 'city', group: 'red', price: 2400, baseRent: 240, houseCost: 1200, hotelCost: 2400, description: 'Detroit of India and gateway to South India.' },
  { id: 24, name: 'Bengaluru', type: 'city', group: 'red', price: 2200, baseRent: 220, houseCost: 1100, hotelCost: 2200, description: 'Silicon Valley of India with booming tech parks.' },
  { id: 25, name: 'Hyderabad', type: 'city', group: 'red', price: 2200, baseRent: 220, houseCost: 1100, hotelCost: 2200, description: 'City of Pearls and global pharma & IT hub.' },
  { id: 26, name: 'Free Parking', type: 'parking', description: 'Safe resting zone. No rent or penalty!' },

  // Left Column (Top -> Bottom)
  { id: 27, name: 'Lucknow', type: 'city', group: 'brown', price: 2000, baseRent: 200, houseCost: 1000, hotelCost: 2000, description: 'City of Nawabs with rich craft and commerce.' },
  { id: 28, name: 'Patna', type: 'city', group: 'brown', price: 2000, baseRent: 200, houseCost: 1000, hotelCost: 2000, description: 'Historic river port and commercial centre of Bihar.' },
  { id: 29, name: 'Community Chest', type: 'community', description: 'Draw a Community Chest card.' },
  { id: 30, name: 'Jaipur', type: 'city', group: 'lightblue', price: 1800, baseRent: 180, houseCost: 900, hotelCost: 1800, description: 'The Pink City, famous for gems and heritage hotels.' },
  { id: 31, name: 'Bhopal', type: 'city', group: 'lightblue', price: 1800, baseRent: 180, houseCost: 900, hotelCost: 1800, description: 'City of Lakes with steady real estate growth.' },
  { id: 32, name: 'Indore', type: 'city', group: 'lightblue', price: 1800, baseRent: 180, houseCost: 900, hotelCost: 1800, description: 'Commercial capital of Madhya Pradesh.' },
  { id: 33, name: 'Transport', type: 'utility', group: 'utility', price: 1500, baseRent: 150, description: 'Inter-city bus transport. Rent is 40× dice roll (100× if both utilities owned).' },
  { id: 34, name: 'Ahmedabad', type: 'city', group: 'pink', price: 1600, baseRent: 160, houseCost: 800, hotelCost: 1600, description: 'Textile and business powerhouse of Gujarat.' },
  { id: 35, name: 'Surat', type: 'city', group: 'pink', price: 1600, baseRent: 160, houseCost: 700, hotelCost: 1400, description: 'Diamond and silk trading capital of India.' },
];

export const CHANCE_CARDS = [
  { id: 'c1', title: 'Bank Dividend', text: 'Bank pays you a dividend of ₹1,000.', type: 'gain', amount: 1000 },
  { id: 'c2', title: 'Travel Bonus', text: 'You won a business travel grant! Receive ₹500.', type: 'gain', amount: 500 },
  { id: 'c3', title: 'Express to Kolkata', text: 'Go directly to Kolkata. Collect ₹2,000 if you pass START.', type: 'moveTo', target: 21 },
  { id: 'c4', title: 'Fast Track', text: 'Move forward 3 spaces.', type: 'moveRel', steps: 3 },
  { id: 'c5', title: 'Property Repairs', text: 'Pay a general repair charge of ₹500.', type: 'pay', amount: 500 },
  { id: 'c6', title: 'Traffic Fine', text: 'Speeding fine! Pay ₹300 to the bank.', type: 'pay', amount: 300 },
  { id: 'c7', title: 'Advance to START', text: 'Advance directly to START and collect ₹2,000!', type: 'moveTo', target: 0 },
  { id: 'c8', title: 'Go To Jail', text: 'Go directly to Jail. Do not collect ₹2,000.', type: 'jail' },
];

export const COMMUNITY_CARDS = [
  { id: 'cc1', title: 'Festival Bonus', text: 'Diwali business bonus! Receive ₹1,000.', type: 'gain', amount: 1000 },
  { id: 'cc2', title: 'Bank Error in Your Favour', text: 'Bank error! Collect ₹2,000.', type: 'gain', amount: 2000 },
  { id: 'cc3', title: 'Medical Expenses', text: 'Pay hospital & medical fees of ₹500.', type: 'pay', amount: 500 },
  { id: 'cc4', title: 'Property Maintenance', text: 'Pay ₹300 for property upkeep.', type: 'pay', amount: 300 },
  { id: 'cc5', title: 'Birthday Celebration', text: 'It is your birthday! Collect ₹200 from every active player.', type: 'birthday', amount: 200 },
  { id: 'cc6', title: 'Tax Refund', text: 'Income tax refund approved! Collect ₹500.', type: 'gain', amount: 500 },
  { id: 'cc7', title: 'Get Out of Jail Free', text: 'Keep this card! Use it anytime to leave Jail for free.', type: 'jailCard' },
];

export const formatINR = (num) => `₹${Number(num || 0).toLocaleString('en-IN')}`;

export const calculateRent = (tile, propState, allProperties, diceTotal = 7) => {
  if (!propState || propState.ownerId == null || propState.mortgaged) return 0;

  if (tile.type === 'railway') {
    const ownedTransit = BOARD_TILES.filter(
      (t) => t.type === 'railway' && allProperties[t.id]?.ownerId === propState.ownerId
    ).length;
    return tile.baseRent * Math.pow(2, Math.max(0, ownedTransit - 1));
  }

  if (tile.type === 'utility') {
    const ownedUtilities = BOARD_TILES.filter(
      (t) => t.type === 'utility' && allProperties[t.id]?.ownerId === propState.ownerId
    ).length;
    return diceTotal * (ownedUtilities >= 2 ? 100 : 40);
  }

  if (tile.type === 'city') {
    if (propState.hotel) return tile.baseRent * 6;
    if (propState.houses > 0) return tile.baseRent * (1 + propState.houses * 1.2);

    const groupTiles = BOARD_TILES.filter((t) => t.group === tile.group);
    const ownsFullGroup = groupTiles.every(
      (t) => allProperties[t.id]?.ownerId === propState.ownerId
    );
    return ownsFullGroup ? tile.baseRent * 2 : tile.baseRent;
  }

  return 0;
};

export const calculateNetWorth = (player, properties) => {
  let total = player.balance;
  Object.entries(properties).forEach(([tileId, prop]) => {
    if (prop.ownerId === player.id) {
      const tile = BOARD_TILES[Number(tileId)];
      total += prop.mortgaged ? tile.price * 0.5 : tile.price;
      total += (prop.houses || 0) * (tile.houseCost || 0);
      if (prop.hotel) total += tile.hotelCost || 0;
    }
  });
  return Math.round(total);
};