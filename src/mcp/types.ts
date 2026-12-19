import type { AppView, DeskData, TimerMode } from '../types/desk.ts';

export interface ServerTimerState {
  mode: TimerMode;
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  cycleCount: number;
  endTimestampMs: number | null;
}

export interface AgentActionEvent {
  type:
    | 'navigate'
    | 'enter_zen'
    | 'exit_zen'
    | 'open_breathing'
    | 'close_breathing'
    | 'preview_chime'
    | 'notify';
  value?: string;
}

export interface ServerDeskSnapshot {
  version: number;
  revision: number;
  updatedAt: string;
  activeView: AppView;
  timer: ServerTimerState;
  desk: DeskData;
  lastAgentAction: {
    tool: string;
    summary: string;
    at: string;
  } | null;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpToolResult {
  content: Array<{ type: 'text'; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}
