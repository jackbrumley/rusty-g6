import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "preact/hooks";
import { IS_LINUX } from "../app/platform";
import { logUiEvent } from "../app/uiLog";
import { withTimeout } from "../app/withTimeout";
import { translate, type Language, type TranslationKey } from "../i18n";
import type { G6Settings, ToastType } from "../types/g6";

const CONNECT_TIMEOUT_MS = 1000;
const READ_TIMEOUT_MS = 15000;

export type DeviceConnection = ReturnType<typeof useDeviceConnection>;

export function useDeviceConnection(
  showToast: (message: string, type: ToastType, durationMs?: number) => void,
  language: Language
) {
  const [connected, setConnected] = useState(false);
  const [statusKey, setStatusKey] = useState<TranslationKey>("status.disconnected");
  const [settings, setSettings] = useState<G6Settings | null>(null);
  const [permissionError, setPermissionError] = useState(false);

  const isConnectingRef = useRef(false);
  const connectedRef = useRef(false);
  const connectAttemptRef = useRef(0);
  const loadRequestRef = useRef(0);
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);

  const showDisconnected = (key: TranslationKey = "status.disconnected") => {
    setConnected(false);
    setStatusKey(key);
    setSettings(null);
  };

  const loadSettings = async () => {
    const requestId = ++loadRequestRef.current;
    try {
      const deviceConnected = await invoke<boolean>("is_device_connected");
      if (requestId !== loadRequestRef.current) {
        return;
      }
      if (!deviceConnected) {
        showDisconnected();
        return;
      }
      setConnected(true);
      setStatusKey("status.connected");
      const loaded = await invoke<G6Settings>("get_device_settings");
      if (requestId === loadRequestRef.current) {
        setSettings(loaded);
      }
    } catch (error) {
      console.error("Error loading settings:", error);
    }
  };

  const readDeviceStateSilently = async () => {
    try {
      setSettings(await withTimeout(invoke<G6Settings>("read_device_state"), READ_TIMEOUT_MS));
    } catch (error) {
      await logUiEvent(`Silent read failed: ${String(error)}`);
    }
  };

  const connectDevice = async (): Promise<void> => {
    if (isConnectingRef.current) {
      return;
    }
    isConnectingRef.current = true;
    const attemptId = ++connectAttemptRef.current;

    try {
      setPermissionError(false);
      await withTimeout(invoke("connect_device"), CONNECT_TIMEOUT_MS);
      if (attemptId !== connectAttemptRef.current) {
        return;
      }
      await logUiEvent("Connected to the G6");
      setConnected(true);
      setStatusKey("status.connected");
      await loadSettings();
      void readDeviceStateSilently();
    } catch (error) {
      if (attemptId !== connectAttemptRef.current) {
        return;
      }
      const message = String(error);
      if (message.includes("Permission denied")) {
        setPermissionError(true);
        showDisconnected("status.permissionDenied");
        await logUiEvent("Connection failed: USB permission denied");
      } else {
        showDisconnected();
        await logUiEvent(`Connection failed: ${message}`);
      }
    } finally {
      if (attemptId === connectAttemptRef.current) {
        isConnectingRef.current = false;
      }
    }
  };

  const resetConnection = async () => {
    try {
      await invoke("disconnect_device");
      await logUiEvent("Connection reset requested from Settings");
      showDisconnected("status.searching");
      showToast(translate(languageRef.current, "toast.reconnecting"), "info", 2500);
      await connectDevice();
    } catch (error) {
      showToast(translate(languageRef.current, "toast.resetFailed", { error: String(error) }), "error");
    }
  };

  const setupUsbPermissions = async () => {
    try {
      showToast(translate(languageRef.current, "toast.settingUpUsb"), "info");
      const result = await invoke<string>("setup_udev_rules");
      await logUiEvent("USB permissions setup command succeeded");
      showToast(result, "success", 5000);
      setPermissionError(false);
    } catch (error) {
      console.error("Failed to setup permissions:", error);
      showToast(translate(languageRef.current, "toast.usbSetupFailed", { error: String(error) }), "error");
    }
  };

  useEffect(() => {
    if (IS_LINUX) {
      invoke<boolean>("check_usb_permissions")
        .then((hasPermissions) => (hasPermissions ? undefined : setupUsbPermissions()))
        .catch((error) => console.error("Failed to check USB permissions:", error));
    }

    const unlistenUpdate = listen("device-update", () => void loadSettings());
    const unlistenAvailability = listen<{ available: boolean }>("device-availability", (event) => {
      if (!event.payload.available) {
        showDisconnected();
      } else if (!isConnectingRef.current && !connectedRef.current) {
        void connectDevice();
      }
    });

    void connectDevice();

    return () => {
      unlistenUpdate.then((unlisten) => unlisten());
      unlistenAvailability.then((unlisten) => unlisten());
    };
  }, []);

  return {
    connected,
    status: translate(language, statusKey),
    settings,
    permissionError,
    resetConnection,
    setupUsbPermissions,
  };
}
