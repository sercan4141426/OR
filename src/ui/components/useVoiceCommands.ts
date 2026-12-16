import { useEffect, useRef, useState } from 'react';
import { listenForCommands, voiceCommandsSupported, type ListenState, type VoiceCommand } from '../../platform/voice';

/** Starts/stops Turkish voice command recognition; the latest handler is always used. */
export function useVoiceCommands(on: boolean, handler: (cmd: VoiceCommand, heard: string) => void) {
  const [state, setState] = useState<ListenState>(voiceCommandsSupported() ? 'off' : 'unsupported');
  const [lastHeard, setLastHeard] = useState('');
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    if (!on) return;
    return listenForCommands(
      (cmd, heard) => {
        setLastHeard(heard);
        h.current(cmd, heard);
      },
      setState,
    );
  }, [on]);
  return { state, lastHeard, supported: voiceCommandsSupported() };
}
