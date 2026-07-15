import { Server } from 'socket.io';

let io = null;

/**
 * Initialize Socket.io server.
 * @param {object} server - HTTP Server instance
 */
export function initSockets(server) {
  io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']
    }
  });

  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

/**
 * Broadcasts a slot update to all connected clients.
 * @param {object} slot - The full updated slot object with level and zone info.
 */
export function broadcastSlotUpdate(slot) {
  if (!io) {
    console.warn('Socket.io has not been initialized yet.');
    return;
  }
  
  console.log(`Broadcasting slot update for ${slot.code}: ${slot.status}`);
  io.emit('slot:update', slot);
}
