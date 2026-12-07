const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const ADMIN_PASS = "admin123";

const rooms = {
  "masa-27": {
    id: "masa-27",
    name: "Masa 27",
    players: [],
    turnIndex: 0,
    isSpinning: false,
    youtubeId: "jfKfPfyJRdk"
  }
};

io.on('connection', (socket) => {
  socket.on('join_room', ({ roomId, user }) => {
    const room = rooms[roomId] || rooms["masa-27"];
    socket.join(room.id);

    const exists = room.players.find(p => p.socketId === socket.id);
    if (!exists && room.players.length < 10) {
      room.players.push({
        socketId: socket.id,
        id: user.id || Math.floor(1000 + Math.random() * 9000),
        name: user.name || "Oyunçu",
        avatar: `https://dicebear.com{socket.id}`,
        hearts: 20000,
        kisses: 0,
        level: Math.floor(1 + Math.random() * 50)
      });
      socket.roomId = room.id;
    }

    io.to(room.id).emit('room_update', room);
    io.to(room.id).emit('chat_message', {
      sender: 'Sistem',
      text: `${user.name} masaya qoşuldu!`,
      isSystem: true
    });
  });

  socket.on('spin_bottle', () => {
    const room = rooms[socket.roomId];
    if (!room || room.isSpinning || room.players.length < 2) return;

    const currentSpinner = room.players[room.turnIndex % room.players.length];
    if (currentSpinner.socketId !== socket.id) return;

    room.isSpinning = true;
    const candidates = room.players.filter(p => p.socketId !== socket.id);
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const targetIndex = room.players.findIndex(p => p.socketId === target.socketId);
    const sliceAngle = 360 / room.players.length;
    const targetAngle = (targetIndex * sliceAngle) + (360 * 5);

    io.to(room.id).emit('bottle_spun', { spinner: currentSpinner, target, angle: targetAngle });

    setTimeout(() => {
      room.isSpinning = false;
      room.turnIndex = targetIndex;
      io.to(room.id).emit('spin_ended', { spinner: currentSpinner, target });
    }, 4000);
  });

  socket.on('send_action', ({ type, targetName }) => {
    const room = rooms[socket.roomId];
    if (!room) return;
    const sender = room.players.find(p => p.socketId === socket.id);
    if (!sender) return;

    if (type === 'kiss') {
      sender.kisses += 1;
      io.to(room.id).emit('chat_message', { sender: 'Sistem', text: `💋 ${sender.name} və ${targetName} öpüşdü!`, isSystem: true });
    } else if (type === 'gift') {
      io.to(room.id).emit('chat_message', { sender: 'Sistem', text: `🎁 ${sender.name}, ${targetName} adlı oyunçuya hədiyyə göndərdi!`, isSystem: true });
    }
    io.to(room.id).emit('room_update', room);
  });

  socket.on('send_chat', (text) => {
    const room = rooms[socket.roomId];
    if (!room) return;
    const sender = room.players.find(p => p.socketId === socket.id);
    if (!sender || !text.trim()) return;
    io.to(room.id).emit('chat_message', { sender: sender.name, text, isSystem: false });
  });

  socket.on('change_music', (videoId) => {
    const room = rooms[socket.roomId];
    if (!room) return;
    room.youtubeId = videoId;
    io.to(room.id).emit('music_updated', videoId);
  });

  // ADMIN ƏMRLƏRİ
  socket.on('admin_action', ({ password, action, targetSocketId, amount, message }) => {
    if (password !== ADMIN_PASS) {
      socket.emit('admin_error', 'Admin şifrəsi yanlışdır!');
      return;
    }
    const room = rooms["masa-27"];
    if (action === 'give_hearts') {
      const p = room.players.find(x => x.socketId === targetSocketId);
      if (p) {
        p.hearts += parseInt(amount || 1000);
        io.to(p.socketId).emit('hearts_updated', p.hearts);
        io.to(room.id).emit('chat_message', { sender: 'ADMIN', text: `👑 Admin ${p.name} hesabına +${amount} ürək göndərdi!`, isSystem: true });
      }
    } else if (action === 'kick') {
      room.players = room.players.filter(x => x.socketId !== targetSocketId);
      io.to(targetSocketId).emit('kicked');
      io.to(room.id).emit('room_update', room);
    } else if (action === 'announce') {
      io.to(room.id).emit('chat_message', { sender: 'ADMIN ELANI', text: `📢 ${message}`, isSystem: true });
    }
  });

  socket.on('disconnect', () => {
    const room = rooms[socket.roomId];
    if (!room) return;
    room.players = room.players.filter(p => p.socketId !== socket.id);
    if (room.turnIndex >= room.players.length) room.turnIndex = 0;
    io.to(room.id).emit('room_update', room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server işləyir: http://localhost:${PORT}`));
