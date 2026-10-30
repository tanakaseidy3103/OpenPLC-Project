import type { DenyReason, PlcEvent } from "./types";

// Português primeiro; ja/en entram como novos dicionários com as mesmas chaves.
const pt = {
  appSubtitle: "Smart Building · Recepção",
  project: "Projeto",
  devices: "Dispositivos",
  gate: "Catraca",
  rfidReader: "Leitor RFID",
  passageSensor: "Sensor de passagem",
  emergencyButton: "Bloqueio operacional",
  online: "Online",
  offline: "Sem conexão com o backend — estado desconhecido",
  reconnecting: "Reconectando…",
  plcIo: "Entradas e saídas do PLC",
  inputs: "Entradas",
  outputs: "Saídas",
  gateOpen: "LIBERADA",
  gateClosed: "TRAVADA",
  gateUnknown: "DESCONHECIDO",
  controlPanel: "Painel de controle (dispositivos simulados)",
  card: "Cartão",
  swipe: "Aproximar cartão",
  passage: "Simular passagem",
  emergencyOn: "Ativar bloqueio",
  emergencyOff: "Desativar bloqueio",
  lastAccess: "Último acesso",
  granted: "Acesso autorizado",
  denied: "Acesso negado",
  events: "Eventos",
  noEvents: "Nenhum evento ainda.",
  requestFailed: "Falha na requisição",
  safetyNote: "Somente simulação / maquete de baixa tensão. Não controla portas reais.",
};

export type TextKey = keyof typeof pt;
export const t = (key: TextKey): string => pt[key];

const reasons: Record<DenyReason, string> = {
  unknown_card: "cartão desconhecido",
  card_not_authorized: "cartão não autorizado",
  plc_kept_locked: "PLC manteve a catraca travada (bloqueio ou sensor de passagem ativo)",
};

export function describeEvent(e: PlcEvent): string {
  switch (e.kind) {
    case "access":
      return e.data.granted
        ? `${e.data.card_id}: ${pt.granted}`
        : `${e.data.card_id}: ${pt.denied} — ${e.data.reason ? reasons[e.data.reason] : ""}`;
    case "gate":
      return `Catraca ${e.data.unlocked ? "liberada" : "travada"}`;
    case "emergency":
      return e.data.active ? "Bloqueio operacional ATIVADO" : "Bloqueio operacional desativado";
    case "passage":
      return "Passagem detectada";
  }
}

export const denyReason = (r: DenyReason): string => reasons[r];
