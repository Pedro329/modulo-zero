// Servidor de salas do Módulo Zero. Cada sala aceita até 5 jogadores.
// Na partida, os dois primeiros da sala trocam estado e acertos entre si.
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const MAX = 5;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map();

const newCode = () => {
  let c;
  do { c = Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join(''); }
  while (rooms.has(c));
  return c;
};
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }

    if (ws.room) {
      const room = rooms.get(ws.room);
      if (!room) return;
      const i = room.players.indexOf(ws);
      const other = i < 2 ? room.players[1 - i] : undefined;   // adversário, se ainda estiver na sala
      if ((m.type === 'state' || m.type === 'hit') && other) send(other, m);
      return;
    }

    if (m.type !== 'create' && m.type !== 'join') return;
    let room;
    if (m.type === 'create') {
      room = { code: newCode(), players: [] };
      rooms.set(room.code, room);
    } else {
      room = rooms.get(String(m.code || '').toUpperCase());
      if (!room) return send(ws, { type: 'error', msg: 'Sala não encontrada.' });
      if (room.players.length >= MAX) return send(ws, { type: 'error', msg: 'Sala cheia.' });
    }
    room.players.push(ws);
    ws.room = room.code;
    send(ws, { type: 'joined', code: room.code, count: room.players.length });
    for (const p of room.players) if (p !== ws) send(p, { type: 'roster', count: room.players.length });
    if (room.players.length === 2) for (const p of room.players) send(p, { type: 'start' });
  });

  ws.on('close', () => {
    const room = ws.room && rooms.get(ws.room);
    if (!room) return;
    const i = room.players.indexOf(ws);
    room.players.splice(i, 1);
    if (room.players.length === 0) { rooms.delete(room.code); return; }
    if (i < 2) for (const p of room.players) send(p, { type: 'left' });
    for (const p of room.players) send(p, { type: 'roster', count: room.players.length });
  });
});

console.log('Servidor do Módulo Zero na porta', PORT);
