import { useEffect } from 'react';
import socket from '../services/socket';
import useSimulationStore from '../store/simulationStore';

export function useCollaboration(roomId) {
    const updateCollaboratorCursor = useSimulationStore(state => state.updateCollaboratorCursor);
    const removeCollaborator = useSimulationStore(state => state.removeCollaborator);
    const setRemoteCollaborators = useSimulationStore(state => state.setRemoteCollaborators);
    const applyRemoteAction = useSimulationStore(state => state.applyRemoteAction);

    useEffect(() => {
        if (!roomId) return;

        // Connect and join the room
        socket.connect();
        socket.emit('join-room', roomId);

        socket.on('user-joined', (userId) => {
            console.log('A teammate joined the room:', userId);
        });

        // Listen for teammate's cursor
        socket.on('cursor-move', (data) => {
            if (updateCollaboratorCursor) {
                updateCollaboratorCursor(data.socketId, data.x, data.y);
            }
        });

        // When a teammate leaves
        socket.on('user-disconnected', (socketId) => {
            if (removeCollaborator) {
                removeCollaborator(socketId);
            }
        });

        // When the room is permanently deleted by the owner
        socket.on('room-deleted', () => {
            alert('The owner has permanently deleted this room. You will be redirected to the home page.');
            window.location.href = '/';
        });

        // Listen for teammate's physics actions (e.g., adding a box)
        socket.on('canvas-action', (data) => {
            if (applyRemoteAction) {
                applyRemoteAction(data);
            }
        });

        // Cleanup when leaving the page
        return () => {
            socket.emit('leave-room', roomId);
            socket.off('user-joined');
            socket.off('cursor-move');
            socket.off('canvas-action');
            socket.off('user-disconnected');
            socket.off('room-deleted');
            socket.disconnect();
            
            // Clear all ghost cursors when we leave
            if (setRemoteCollaborators) {
                setRemoteCollaborators([]);
            }
        };
    }, [roomId, updateCollaboratorCursor, removeCollaborator, setRemoteCollaborators, applyRemoteAction]);

    // Functions to call from your components to send data OUT
    const broadcastAction = (actionType, payload) => {
        socket.emit('canvas-action', { roomId, action: actionType, payload });
        
        // Save to DB (you can debounce this if it fires too often)
        const storeState = useSimulationStore.getState();
        const snapshotFn = storeState.getSnapshotFn;
        
        if (snapshotFn) {
            const physicsSnapshot = snapshotFn();
            socket.emit('save-state', { roomId, canvasState: physicsSnapshot });
        } else {
            socket.emit('save-state', { roomId, canvasState: storeState });
        }
    };

    const broadcastCursor = (x, y) => {
        socket.emit('cursor-move', { roomId, x, y });
    };

    return { broadcastAction, broadcastCursor };
}