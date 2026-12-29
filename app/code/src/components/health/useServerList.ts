import { useEffect, useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import type { HealthReport, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, reportBackendError } from '../../services/tauri';
import { HealthListTarget, listDifference, serverListIds } from '../../utils/healthList';
import { useListHealth } from '../../hooks/useListHealth';
import { ask } from '../common/ask';

interface ServerListInput {
  t: TFunction;
  paths: StudioPathsUI;
  mods: ModInfo[];
  profileReport: HealthReport | null;
  profileChecking: boolean;
  profileStage: 'quick' | 'full' | 'scripts' | null;
  profileRecheck: () => void;
  profileName: string | null;
  say: (what: string) => void;
  nameOf: (id: string) => string;
}

export const useServerList = ({ t, paths, mods, profileReport, profileChecking, profileStage, profileRecheck, profileName, say, nameOf }: ServerListInput) => {
  const [servers, setServers] = useState<{ name: string; mods: string[]; file_path: string }[]>([]);
  const loadServers = () => {
    if (!paths.user_zomboid_dir) return;
    TauriService.listServerConfigs(paths.user_zomboid_dir)
      .then((list) => setServers((list as { name: string; mods: string[]; file_path: string }[]).map((s) => ({ name: s.name, mods: s.mods, file_path: s.file_path }))))
      .catch(() => setServers([]));
  };
  useEffect(loadServers, [paths.user_zomboid_dir]);
  const [listTarget, setListTarget] = useState<HealthListTarget>({ kind: 'profile' });
  const serverIds = useMemo(() => {
    if (listTarget.kind !== 'server') return null;
    const server = servers.find((s) => s.name === listTarget.name);
    return server ? serverListIds(server.mods) : null;
  }, [listTarget, servers]);
  const serverHealth = useListHealth(paths, serverIds);
  const onServer = listTarget.kind === 'server';
  const report = onServer ? serverHealth.report : profileReport;
  const checking = onServer ? serverHealth.checking : profileChecking;
  const checkStage = onServer ? (serverHealth.checking ? 'full' : null) : profileStage;
  const onRecheck = onServer ? () => void serverHealth.recheck() : profileRecheck;

  const profileOn = useMemo(() => mods.filter((m) => m.enabled).map((m) => m.mod_id), [mods]);
  const serverDiff = useMemo(() => (serverIds ? listDifference(profileOn, serverIds) : null), [profileOn, serverIds]);
  const [serverBusy, setServerBusy] = useState(false);
  const writeServerList = async (ids: string[], said: string) => {
    const server = listTarget.kind === 'server' ? servers.find((x) => x.name === listTarget.name) : undefined;
    if (!server) return;
    setServerBusy(true);
    try {
      const written = await TauriService.syncClientToServer(paths, server.file_path, ids);
      say(`${said} ${t('health.list.written', { name: server.name, count: written.mods.length })}`);
      loadServers();
    } catch (err) {
      reportBackendError("Writing the server's list", err);
    } finally {
      setServerBusy(false);
    }
  };
  const writeProfileToServer = async () => {
    if (!serverDiff || listTarget.kind !== 'server') return;
    if (!(await ask({ body: t('health.list.writeConfirm', { name: listTarget.name, server: serverIds?.length ?? 0, profile: profileOn.length, profileName: profileName ?? '-' }), danger: true }))) return;
    void writeServerList(profileOn, '');
  };
  const takeOffServer = async (modId: string) => {
    if (!serverIds || listTarget.kind !== 'server') return;
    if (!(await ask(t('health.list.takeOffConfirm', { mod: nameOf(modId), name: listTarget.name })))) return;
    void writeServerList(serverIds.filter((id) => id !== modId), t('health.list.takenOff', { mod: nameOf(modId) }));
  };

  return { refreshServerCards: serverHealth.refreshCards, servers, listTarget, setListTarget, serverIds, report, checking, checkStage, onRecheck, serverDiff, serverBusy, writeProfileToServer, takeOffServer };
};
