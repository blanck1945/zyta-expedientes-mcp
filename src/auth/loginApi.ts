function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export async function fetchAccessToken(
  baseUrl: string,
  email: string,
  password: string,
): Promise<string> {
  const url = `${normalizeBaseUrl(baseUrl)}/auth/login`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 800);
    try {
      const j = JSON.parse(text) as { message?: string };
      if (typeof j.message === "string") detail = j.message;
    } catch {
      /* raw */
    }
    throw new Error(`Login falló (${res.status}): ${detail}`);
  }

  const data = JSON.parse(text) as { accessToken?: string };
  if (!data.accessToken) {
    throw new Error("La respuesta no incluye accessToken");
  }
  return data.accessToken;
}
