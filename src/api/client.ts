export async function request<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`요청 실패: ${path} (${res.status})`);
  return res.json() as Promise<T>;
}
