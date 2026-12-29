import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertOctagon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createCampuslySocket } from '../../lib/socket';
import { gateApi } from './api';

export default function CampusAlertBanner() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: alerts } = useQuery({
    queryKey: ['gate', 'alerts', 'active'],
    queryFn: gateApi.getActiveAlerts,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['gate', 'alerts', 'active'] });
    };
    socket.on('campus:alert', refresh);
    socket.on('campus:alert:resolved', refresh);
    return () => {
      socket.off('campus:alert', refresh);
      socket.off('campus:alert:resolved', refresh);
      socket.disconnect();
    };
  }, [user, queryClient]);

  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="space-y-1 bg-rose-600 px-4 py-2.5 text-white shadow-sm">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 text-sm"
        >
          <AlertOctagon className="h-4 w-4 shrink-0" />
          <span className="rounded bg-rose-800 px-1.5 py-0.5 text-xs font-bold">
            {alert.severity}
          </span>
          <strong className="font-semibold">{alert.title}:</strong>
          <span>{alert.message}</span>
        </div>
      ))}
    </div>
  );
}
