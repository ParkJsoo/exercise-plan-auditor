import type { components } from "./api-schema";

type Schema = components["schemas"];
export type DemoCase = Schema["DemoCase"];
export type Audit = Schema["AuditResponse"];
export type Derived = Schema["Derived"];
export type Finding = Schema["Finding"];
export type Span = Schema["Span"];
export type RuleDefinition = Schema["RuleDefinition"];
export type ReplayRequest = Schema["ReplayRequest"];
export type StructuredRequest = Schema["StructuredRequest"];
export type OverrideRequest = Schema["OverrideRequest"];

async function api<T>(path: string, signal: AbortSignal, input?: ReplayRequest | StructuredRequest): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, input ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  } : { signal });
  if (!response.ok) {
    const detail = response.status === 422 ? "요청 형식 또는 입력 범위를 확인하세요." : "로컬 API에 연결할 수 없습니다.";
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export const fetchCases = (signal: AbortSignal) => api<DemoCase[]>("cases", signal);
export const fetchRules = (signal: AbortSignal) => api<Schema["Ruleset"][]>("rulesets", signal);
export const replay = (input: ReplayRequest, signal: AbortSignal) => api<Audit>("audits", signal, input);
export const checkStructured = (input: StructuredRequest, signal: AbortSignal) =>
  api<Audit>("audits/structured", signal, input);
