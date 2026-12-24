import { io, type Socket } from 'socket.io-client';
import { AUTH_TOKEN_KEY } from './api';

export function createAttendanceSocket(): Socket {
  const token = localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined;
  const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;

  return io(socketUrl, {
    auth: { token },
    autoConnect: true,
    transports: ['websocket', 'polling'],
  });
}

export function createCampuslySocket(): Socket {
  return createAttendanceSocket();
}
