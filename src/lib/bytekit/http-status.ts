/** HTTP status code reference. */

export interface HttpStatus {
  code: number;
  name: string;
  description: string;
  /** Where it is defined. */
  spec: string;
  /** A practical note: when to use it, or what usually causes it. */
  tip?: string;
  /** Rarely seen, deprecated or not part of the IANA registry. */
  unofficial?: boolean;
}

export const STATUS_CLASSES: Record<number, { label: string; summary: string }> = {
  1: { label: "1xx Informational", summary: "The request was received and the process is continuing." },
  2: { label: "2xx Success", summary: "The request was received, understood and accepted." },
  3: { label: "3xx Redirection", summary: "Further action is needed to complete the request." },
  4: { label: "4xx Client error", summary: "The request is wrong or cannot be fulfilled as sent." },
  5: { label: "5xx Server error", summary: "The server failed to fulfil a valid request." },
};

export const HTTP_STATUSES: HttpStatus[] = [
  { code: 100, name: "Continue", description: "The server has received the request headers and the client should go ahead and send the body.", spec: "RFC 9110", tip: "Sent in answer to an Expect: 100-continue header, usually before a large upload." },
  { code: 101, name: "Switching Protocols", description: "The server agrees to switch to the protocol named in the Upgrade header.", spec: "RFC 9110", tip: "What you see when a WebSocket connection opens." },
  { code: 102, name: "Processing", description: "The server has accepted the request but has not finished it yet.", spec: "RFC 2518 (WebDAV)", unofficial: true },
  { code: 103, name: "Early Hints", description: "Sends Link headers ahead of the final response so the browser can start preloading.", spec: "RFC 8297" },

  { code: 200, name: "OK", description: "The request succeeded. What the body contains depends on the method.", spec: "RFC 9110" },
  { code: 201, name: "Created", description: "The request succeeded and a new resource was created.", spec: "RFC 9110", tip: "Return it from POST, with a Location header pointing at the new resource." },
  { code: 202, name: "Accepted", description: "The request was accepted for processing, which has not finished and may not succeed.", spec: "RFC 9110", tip: "Good for work that is queued and done later." },
  { code: 203, name: "Non-Authoritative Information", description: "The response was modified by a proxy on its way from the origin server.", spec: "RFC 9110" },
  { code: 204, name: "No Content", description: "The request succeeded and there is no body to send.", spec: "RFC 9110", tip: "Common for DELETE, and for PUT or PATCH when nothing needs to be returned." },
  { code: 205, name: "Reset Content", description: "The request succeeded; the client should reset the document view, such as clearing a form.", spec: "RFC 9110" },
  { code: 206, name: "Partial Content", description: "The server is sending only the byte range the client asked for.", spec: "RFC 9110", tip: "Used for resumable downloads and video seeking." },
  { code: 207, name: "Multi-Status", description: "The body holds several status codes for several operations.", spec: "RFC 4918 (WebDAV)" },
  { code: 208, name: "Already Reported", description: "The members of a binding were already listed earlier in the same response.", spec: "RFC 5842 (WebDAV)", unofficial: true },
  { code: 226, name: "IM Used", description: "The response is the result of instance manipulations applied to the resource.", spec: "RFC 3229", unofficial: true },

  { code: 300, name: "Multiple Choices", description: "There is more than one possible response and the client should choose one.", spec: "RFC 9110" },
  { code: 301, name: "Moved Permanently", description: "The resource has a new permanent URL, given in the Location header.", spec: "RFC 9110", tip: "Browsers may change POST to GET when following it. Use 308 to keep the method." },
  { code: 302, name: "Found", description: "The resource is temporarily at a different URL.", spec: "RFC 9110", tip: "Browsers may change POST to GET when following it. Use 307 to keep the method." },
  { code: 303, name: "See Other", description: "The response to the request can be found at another URL using GET.", spec: "RFC 9110", tip: "The right redirect after a form POST, so a refresh does not resubmit." },
  { code: 304, name: "Not Modified", description: "The cached copy is still good; no body is sent.", spec: "RFC 9110", tip: "The answer to a conditional request with If-None-Match or If-Modified-Since." },
  { code: 305, name: "Use Proxy", description: "The resource must be accessed through a proxy. Deprecated for security reasons.", spec: "RFC 9110", unofficial: true },
  { code: 307, name: "Temporary Redirect", description: "The resource is temporarily at a different URL; repeat the request there with the same method and body.", spec: "RFC 9110" },
  { code: 308, name: "Permanent Redirect", description: "The resource has a new permanent URL; repeat the request there with the same method and body.", spec: "RFC 9110" },

  { code: 400, name: "Bad Request", description: "The server cannot process the request because it is malformed.", spec: "RFC 9110", tip: "Invalid JSON, missing required fields, a bad query string." },
  { code: 401, name: "Unauthorized", description: "Authentication is required and has failed or was not provided.", spec: "RFC 9110", tip: "Means “not logged in”. The response should carry a WWW-Authenticate header." },
  { code: 402, name: "Payment Required", description: "Reserved for future use; some APIs use it when a payment or quota is needed.", spec: "RFC 9110" },
  { code: 403, name: "Forbidden", description: "The server understood the request but refuses to authorise it.", spec: "RFC 9110", tip: "Means “logged in, but not allowed”. Logging in again will not help." },
  { code: 404, name: "Not Found", description: "The server cannot find the resource.", spec: "RFC 9110", tip: "Also used to hide that a resource exists from someone who may not see it." },
  { code: 405, name: "Method Not Allowed", description: "The resource exists but does not support this HTTP method.", spec: "RFC 9110", tip: "The response must list the supported methods in an Allow header." },
  { code: 406, name: "Not Acceptable", description: "The server cannot produce a response matching the Accept headers.", spec: "RFC 9110" },
  { code: 407, name: "Proxy Authentication Required", description: "The client must first authenticate with the proxy.", spec: "RFC 9110" },
  { code: 408, name: "Request Timeout", description: "The server gave up waiting for the client to send the request.", spec: "RFC 9110" },
  { code: 409, name: "Conflict", description: "The request conflicts with the current state of the resource.", spec: "RFC 9110", tip: "Edit conflicts, duplicate unique values, version mismatches." },
  { code: 410, name: "Gone", description: "The resource used to exist and has been removed for good.", spec: "RFC 9110", tip: "Unlike 404, it tells crawlers to drop the URL." },
  { code: 411, name: "Length Required", description: "The server requires a Content-Length header.", spec: "RFC 9110" },
  { code: 412, name: "Precondition Failed", description: "A condition in the request headers, such as If-Match, was not met.", spec: "RFC 9110" },
  { code: 413, name: "Content Too Large", description: "The request body is larger than the server is willing to process.", spec: "RFC 9110", tip: "Formerly “Payload Too Large”. Often an upload limit on a proxy such as nginx." },
  { code: 414, name: "URI Too Long", description: "The URL is longer than the server is willing to interpret.", spec: "RFC 9110" },
  { code: 415, name: "Unsupported Media Type", description: "The body is in a format the server does not support for this resource.", spec: "RFC 9110", tip: "Check the Content-Type header of the request." },
  { code: 416, name: "Range Not Satisfiable", description: "The requested byte range lies outside the resource.", spec: "RFC 9110" },
  { code: 417, name: "Expectation Failed", description: "The server cannot meet the Expect header.", spec: "RFC 9110" },
  { code: 418, name: "I'm a teapot", description: "The server refuses to brew coffee because it is, permanently, a teapot.", spec: "RFC 2324 (April Fools')", unofficial: true },
  { code: 421, name: "Misdirected Request", description: "The request reached a server that cannot produce a response for that host.", spec: "RFC 9110" },
  { code: 422, name: "Unprocessable Content", description: "The request is well-formed but its contents fail validation.", spec: "RFC 9110", tip: "Common for validation errors in JSON APIs." },
  { code: 423, name: "Locked", description: "The resource is locked.", spec: "RFC 4918 (WebDAV)" },
  { code: 424, name: "Failed Dependency", description: "The request failed because an earlier request it depends on failed.", spec: "RFC 4918 (WebDAV)" },
  { code: 425, name: "Too Early", description: "The server will not risk processing a request that might be replayed.", spec: "RFC 8470" },
  { code: 426, name: "Upgrade Required", description: "The client must switch to a different protocol, named in the Upgrade header.", spec: "RFC 9110" },
  { code: 428, name: "Precondition Required", description: "The server requires the request to be conditional, to prevent lost updates.", spec: "RFC 6585" },
  { code: 429, name: "Too Many Requests", description: "The client has sent too many requests in a given time.", spec: "RFC 6585", tip: "Rate limiting. Check the Retry-After header before trying again." },
  { code: 431, name: "Request Header Fields Too Large", description: "The headers, or one of them, are too large.", spec: "RFC 6585", tip: "Often an oversized cookie." },
  { code: 451, name: "Unavailable For Legal Reasons", description: "The resource cannot be provided for legal reasons.", spec: "RFC 7725" },
  { code: 499, name: "Client Closed Request", description: "The client closed the connection before the server answered.", spec: "nginx", unofficial: true },

  { code: 500, name: "Internal Server Error", description: "The server hit an unexpected condition.", spec: "RFC 9110", tip: "An unhandled exception. The details are in the server's logs, not the response." },
  { code: 501, name: "Not Implemented", description: "The server does not support the functionality needed for the request.", spec: "RFC 9110" },
  { code: 502, name: "Bad Gateway", description: "A gateway or proxy got an invalid response from the upstream server.", spec: "RFC 9110", tip: "The app behind the proxy crashed, is restarting or is not listening." },
  { code: 503, name: "Service Unavailable", description: "The server cannot handle the request right now, usually from overload or maintenance.", spec: "RFC 9110", tip: "Send a Retry-After header if you know when it will be back." },
  { code: 504, name: "Gateway Timeout", description: "A gateway or proxy did not get a response from the upstream server in time.", spec: "RFC 9110", tip: "The upstream is too slow: look at slow queries or raise the proxy timeout." },
  { code: 505, name: "HTTP Version Not Supported", description: "The server does not support the HTTP version used in the request.", spec: "RFC 9110" },
  { code: 506, name: "Variant Also Negotiates", description: "The server has a content negotiation configuration error.", spec: "RFC 2295", unofficial: true },
  { code: 507, name: "Insufficient Storage", description: "The server cannot store what it needs to complete the request.", spec: "RFC 4918 (WebDAV)" },
  { code: 508, name: "Loop Detected", description: "The server found an infinite loop while processing the request.", spec: "RFC 5842 (WebDAV)", unofficial: true },
  { code: 510, name: "Not Extended", description: "Further extensions to the request are required. Historic.", spec: "RFC 2774", unofficial: true },
  { code: 511, name: "Network Authentication Required", description: "The client must authenticate to get network access.", spec: "RFC 6585", tip: "What a captive portal, such as hotel Wi-Fi, should return." },
  { code: 520, name: "Web Server Returned an Unknown Error", description: "Cloudflare got an empty or unexpected response from the origin.", spec: "Cloudflare", unofficial: true },
  { code: 521, name: "Web Server Is Down", description: "Cloudflare could not connect: the origin refused the connection.", spec: "Cloudflare", unofficial: true },
  { code: 522, name: "Connection Timed Out", description: "Cloudflare could not reach the origin before the TCP handshake timed out.", spec: "Cloudflare", unofficial: true },
  { code: 524, name: "A Timeout Occurred", description: "Cloudflare connected to the origin, but it did not answer in time.", spec: "Cloudflare", unofficial: true },
];

export function findStatus(code: number): HttpStatus | undefined {
  return HTTP_STATUSES.find((s) => s.code === code);
}

/** Filters by code (a prefix such as `40` or a class such as `4xx`) or by words in the name, description and tip. */
export function searchStatuses(query: string, translate: (text: string) => string = () => ""): HttpStatus[] {
  const q = query.trim().toLowerCase();
  if (q === "") return HTTP_STATUSES;
  if (/^[1-5]xx$/.test(q)) return HTTP_STATUSES.filter((s) => Math.floor(s.code / 100) === Number(q[0]));
  if (/^\d{1,3}$/.test(q)) return HTTP_STATUSES.filter((s) => String(s.code).startsWith(q));
  const words = q.split(/\s+/);
  return HTTP_STATUSES.filter((s) => {
    const haystack = `${s.code} ${s.name} ${s.description} ${s.tip ?? ""} ${s.spec} ${translate(s.spec)} ${translate(s.description)} ${translate(s.tip ?? "")} ${translate(s.name)} ${translate(STATUS_CLASSES[Math.floor(s.code / 100)].label)}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
