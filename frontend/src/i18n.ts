import type { DenyReason, PlcEvent } from "./types";

export type Lang = "ja" | "en" | "pt";

const ja = {
  appSubtitle: "スマートビル・受付 — PLC監視ダッシュボード",
  project: "プロジェクト",
  devices: "デバイス",
  gate: "改札（ターンスタイル）",
  rfidReader: "RFIDリーダー",
  passageSensor: "通過センサー",
  emergencyButton: "非常停止（運用ロック）",
  online: "バックエンド接続中",
  reconnecting: "再接続中…",
  offline: "バックエンドと未接続 — 状態は不明です",
  modeSimulation: "シミュレーションモード",
  modeOpenPlc: "OpenPLCモード",
  modeSimulationDesc: "独立したPythonエンジン（OpenPLCではありません）",
  modeOpenPlcDesc: "OpenPLC Runtime v4 へのREST接続",
  plcIo: "PLC入出力（リアルタイム）",
  inputs: "入力",
  outputs: "出力",
  gateOpen: "解錠",
  gateClosed: "施錠",
  gateUnknown: "不明",
  controlPanel: "シミュレーション操作",
  simOnly: "この操作はシミュレーションモードでのみ使用できます",
  card: "カード",
  swipe: "カードをかざす",
  passage: "通過を模擬",
  emergencyOn: "非常停止を有効化",
  emergencyOff: "非常停止を解除",
  lastAccess: "直近のアクセス",
  granted: "入場許可",
  denied: "入場拒否",
  events: "イベント履歴",
  noEvents: "まだイベントはありません。",
  requestFailed: "リクエストに失敗しました",
  safetyNote: "シミュレーション／低電圧模型専用。実際のドアは制御しません。",
  language: "言語",
  runtimePanel: "PLC接続状態（OpenPLC Runtime）",
  runtimeNotApplicable: "シミュレーションモードでは OpenPLC Runtime を使用しません。",
  runtimeChecking: "接続を確認中…",
  runtimeUrl: "接続先",
  runtimeReachable: "到達",
  runtimeAuth: "認証",
  runtimePlcStatus: "PLC状態",
  runtimeSwitch: "スイッチ位置",
  yes: "はい",
  no: "いいえ",
  runtimeStart: "PLCを開始",
  runtimeStop: "PLCを停止",
  runtimeUpload: "プロジェクト（ZIP）を送信・コンパイル",
  runtimeCompile: "コンパイル状態",
  runtimeNoFile: "ZIPファイルを選択してください",
  configPanel: "システム設定",
  configVersion: "バージョン",
  configMode: "PLCモード",
  configTls: "TLS証明書の検証",
  configCredentials: "認証情報（値は表示しません）",
  configured: "設定済み",
  notConfigured: "未設定",
  loading: "読み込み中…",
  eventsCount: "件",
  notImplemented: "未実装：OpenPLC Runtime の変数の読み書きはREST APIにありません",
  reasonUnknownCard: "未登録のカード",
  reasonCardNotAuthorized: "入場権限のないカード",
  reasonPlcKeptLocked: "PLCが施錠を維持（非常停止または通過センサーが有効）",
  evGateOpen: "改札を解錠",
  evGateLocked: "改札を施錠",
  evEmergencyOn: "非常停止を有効化",
  evEmergencyOff: "非常停止を解除",
  evPassage: "通過を検出",
};

export type TextKey = keyof typeof ja;
type Dict = Record<TextKey, string>;

const en: Dict = {
  appSubtitle: "Smart Building · Reception — PLC monitoring dashboard",
  project: "Project",
  devices: "Devices",
  gate: "Turnstile gate",
  rfidReader: "RFID reader",
  passageSensor: "Passage sensor",
  emergencyButton: "Emergency lock (operational)",
  online: "Backend connected",
  reconnecting: "Reconnecting…",
  offline: "No connection to the backend — state unknown",
  modeSimulation: "SIMULATION MODE",
  modeOpenPlc: "OPENPLC MODE",
  modeSimulationDesc: "Independent Python engine (not OpenPLC)",
  modeOpenPlcDesc: "REST connection to OpenPLC Runtime v4",
  plcIo: "PLC inputs and outputs (live)",
  inputs: "Inputs",
  outputs: "Outputs",
  gateOpen: "UNLOCKED",
  gateClosed: "LOCKED",
  gateUnknown: "UNKNOWN",
  controlPanel: "Simulation controls",
  simOnly: "This control is only available in simulation mode",
  card: "Card",
  swipe: "Present card",
  passage: "Simulate passage",
  emergencyOn: "Activate emergency lock",
  emergencyOff: "Release emergency lock",
  lastAccess: "Last access",
  granted: "Access granted",
  denied: "Access denied",
  events: "Event history",
  noEvents: "No events yet.",
  requestFailed: "Request failed",
  safetyNote: "Simulation / low-voltage model only. Does not control real doors.",
  language: "Language",
  runtimePanel: "PLC connection (OpenPLC Runtime)",
  runtimeNotApplicable: "Simulation mode does not use the OpenPLC Runtime.",
  runtimeChecking: "Checking connection…",
  runtimeUrl: "Endpoint",
  runtimeReachable: "Reachable",
  runtimeAuth: "Authenticated",
  runtimePlcStatus: "PLC state",
  runtimeSwitch: "Switch position",
  yes: "yes",
  no: "no",
  runtimeStart: "Start PLC",
  runtimeStop: "Stop PLC",
  runtimeUpload: "Upload project (ZIP) and compile",
  runtimeCompile: "Compilation status",
  runtimeNoFile: "Select a ZIP file first",
  configPanel: "System configuration",
  configVersion: "Version",
  configMode: "PLC mode",
  configTls: "TLS certificate verification",
  configCredentials: "Credentials (values are never shown)",
  configured: "configured",
  notConfigured: "not configured",
  loading: "Loading…",
  eventsCount: "events",
  notImplemented: "NOT IMPLEMENTED: the OpenPLC Runtime REST API has no variable read/write",
  reasonUnknownCard: "unknown card",
  reasonCardNotAuthorized: "card not authorized",
  reasonPlcKeptLocked: "PLC kept the gate locked (emergency or passage sensor active)",
  evGateOpen: "Gate unlocked",
  evGateLocked: "Gate locked",
  evEmergencyOn: "Emergency lock activated",
  evEmergencyOff: "Emergency lock released",
  evPassage: "Passage detected",
};

const pt: Dict = {
  appSubtitle: "Smart Building · Recepção — painel de monitoramento do PLC",
  project: "Projeto",
  devices: "Dispositivos",
  gate: "Catraca",
  rfidReader: "Leitor RFID",
  passageSensor: "Sensor de passagem",
  emergencyButton: "Bloqueio operacional (emergência)",
  online: "Backend conectado",
  reconnecting: "Reconectando…",
  offline: "Sem conexão com o backend — estado desconhecido",
  modeSimulation: "MODO SIMULAÇÃO",
  modeOpenPlc: "MODO OPENPLC",
  modeSimulationDesc: "Motor Python independente (não é o OpenPLC)",
  modeOpenPlcDesc: "Conexão REST com o OpenPLC Runtime v4",
  plcIo: "Entradas e saídas do PLC (ao vivo)",
  inputs: "Entradas",
  outputs: "Saídas",
  gateOpen: "LIBERADA",
  gateClosed: "TRAVADA",
  gateUnknown: "DESCONHECIDO",
  controlPanel: "Controles de simulação",
  simOnly: "Este controle só está disponível no modo simulação",
  card: "Cartão",
  swipe: "Aproximar cartão",
  passage: "Simular passagem",
  emergencyOn: "Ativar bloqueio",
  emergencyOff: "Desativar bloqueio",
  lastAccess: "Último acesso",
  granted: "Acesso autorizado",
  denied: "Acesso negado",
  events: "Histórico de eventos",
  noEvents: "Nenhum evento ainda.",
  requestFailed: "Falha na requisição",
  safetyNote: "Somente simulação / maquete de baixa tensão. Não controla portas reais.",
  language: "Idioma",
  runtimePanel: "Conexão com o PLC (OpenPLC Runtime)",
  runtimeNotApplicable: "O modo simulação não usa o OpenPLC Runtime.",
  runtimeChecking: "Verificando conexão…",
  runtimeUrl: "Endereço",
  runtimeReachable: "Alcançável",
  runtimeAuth: "Autenticado",
  runtimePlcStatus: "Estado do PLC",
  runtimeSwitch: "Posição da chave",
  yes: "sim",
  no: "não",
  runtimeStart: "Iniciar PLC",
  runtimeStop: "Parar PLC",
  runtimeUpload: "Enviar projeto (ZIP) e compilar",
  runtimeCompile: "Estado da compilação",
  runtimeNoFile: "Selecione um arquivo ZIP",
  configPanel: "Configuração do sistema",
  configVersion: "Versão",
  configMode: "Modo do PLC",
  configTls: "Verificação do certificado TLS",
  configCredentials: "Credenciais (valores nunca são exibidos)",
  configured: "configurado",
  notConfigured: "não configurado",
  loading: "Carregando…",
  eventsCount: "eventos",
  notImplemented: "NÃO IMPLEMENTADO: a API REST do Runtime não lê/escreve variáveis",
  reasonUnknownCard: "cartão desconhecido",
  reasonCardNotAuthorized: "cartão não autorizado",
  reasonPlcKeptLocked: "PLC manteve a catraca travada (bloqueio ou sensor de passagem ativo)",
  evGateOpen: "Catraca liberada",
  evGateLocked: "Catraca travada",
  evEmergencyOn: "Bloqueio operacional ATIVADO",
  evEmergencyOff: "Bloqueio operacional desativado",
  evPassage: "Passagem detectada",
};

export const dictionaries: Record<Lang, Dict> = { ja, en, pt };
export const LANGS: Lang[] = ["ja", "en", "pt"];
export const LANG_NAMES: Record<Lang, string> = { ja: "日本語", en: "English", pt: "Português" };
const LOCALES: Record<Lang, string> = { ja: "ja-JP", en: "en-US", pt: "pt-BR" };

const STORAGE_KEY = "aiplc.lang";
let current: Lang = "ja";

function initial(): Lang {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved === "ja" || saved === "en" || saved === "pt") return saved;
  } catch {
    // ambiente sem localStorage (ex.: testes): usa o padrão
  }
  return "ja";
}
current = initial();

export const getLang = (): Lang => current;

export function setLang(lang: Lang): void {
  current = lang;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, lang);
  } catch {
    // sem persistência
  }
}

export const t = (key: TextKey): string => dictionaries[current][key];
export const locale = (): string => LOCALES[current];

const REASON_KEYS: Record<DenyReason, TextKey> = {
  unknown_card: "reasonUnknownCard",
  card_not_authorized: "reasonCardNotAuthorized",
  plc_kept_locked: "reasonPlcKeptLocked",
};

export const denyReason = (r: DenyReason): string => t(REASON_KEYS[r]);

export function describeEvent(e: PlcEvent): string {
  switch (e.kind) {
    case "access":
      return e.data.granted
        ? `${e.data.card_id}: ${t("granted")}`
        : `${e.data.card_id}: ${t("denied")} — ${e.data.reason ? denyReason(e.data.reason) : ""}`;
    case "gate":
      return e.data.unlocked ? t("evGateOpen") : t("evGateLocked");
    case "emergency":
      return e.data.active ? t("evEmergencyOn") : t("evEmergencyOff");
    case "passage":
      return t("evPassage");
  }
}
