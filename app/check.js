/* Answer normalising and hashing. Shared by the website and the build script, so both mark answers identically.
   Answers are never stored in the site: only salted SHA-256 hashes of the accepted forms. */
(function (root) {
  "use strict";

  // ---- SHA-256 (small pure-JS version, works on file:// and https) ----
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function utf8(s) { return unescape(encodeURIComponent(s)); }
  function sha256(msg) {
    const s = utf8(msg), l = s.length, words = [];
    for (let i = 0; i < l; i++) words[i >> 2] |= (s.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    words[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    words[(((l + 8) >> 6) + 1) * 16 - 1] = l * 8;
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const W = new Array(64);
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let j = 0; j < words.length; j += 16) {
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        if (i < 16) W[i] = words[j + i] | 0;
        else {
          const s0 = r(W[i-15], 7) ^ r(W[i-15], 18) ^ (W[i-15] >>> 3);
          const s1 = r(W[i-2], 17) ^ r(W[i-2], 19) ^ (W[i-2] >>> 10);
          W[i] = (W[i-16] + s0 + W[i-7] + s1) | 0;
        }
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  // ---- normalising typed answers ----
  const SUP = { "⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9","⁻":"-" };
  function norm(input) {
    let s = String(input == null ? "" : input).toLowerCase().trim();
    s = s.replace(/[−–—]/g, "-").replace(/½/g, "1/2").replace(/¼/g, "1/4").replace(/¾/g, "3/4")
         .replace(/[×·]/g, "*").replace(/÷/g, "/");
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, m => "^" + [...m].map(c => SUP[c]).join(""));
    s = s.replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "$1+$2/$3");          // mixed numbers: 4 1/12 -> 4+1/12
    s = s.replace(/\s+and\s+/g, ",").replace(/;/g, ",");
    if (/^\$?-?\d{1,3}(,\d{3})+(\.\d+)?%?$/.test(s.replace(/\s+/g, ""))) s = s.replace(/,/g, "");   // 12,266.50 -> 12266.50
    s = s.replace(/\$/g, "").replace(/\s+/g, "");
    s = s.replace(/(kg|cm|minutes|mins|min)$/, "");
    s = s.replace(/(\d)x10(?=\^)/g, "$1*10").replace(/(\d)\*10\*\*/g, "$1*10^");
    s = s.replace(/\d+\.\d+/g, m => m.replace(/0+$/, "").replace(/\.$/, ""));   // 57.80 -> 57.8
    if (/^[a-z]=[^=a-z,]*$/.test(s)) s = s.slice(2);                   // x=5 -> 5
    const t = s.replace(/([a-z])(\d+)/g, "$1^$2");
    const m = (/[\d^]/.test(t) || t.length <= 3) && t.match(/^(-?\d*)((?:[a-z](?:\^-?\d+)?)+)$/);   // algebra term like 15a^6 or b^9a^8 (not plain words)
    if (m) {
      const pw = {};
      for (const x of m[2].matchAll(/([a-z])(?:\^(-?\d+))?/g)) pw[x[1]] = (pw[x[1]] || 0) + (x[2] === undefined ? 1 : +x[2]);
      let c = m[1]; if (c === "-") c = "-1";
      const letters = Object.keys(pw).sort().filter(k => pw[k] !== 0).map(k => k + (pw[k] === 1 ? "" : "^" + pw[k])).join("");
      if (!letters) return c || "1";
      return (c === "" || c === "1" ? "" : c === "-1" ? "-" : c) + letters;
    }
    return s;
  }
  function sortedNorm(input) { return norm(input).split(",").filter(Boolean).sort().join(","); }
  function tokens(alt) { return alt.startsWith("~") ? "~" + sortedNorm(alt.slice(1)) : norm(alt); }
  function hashToken(salt, token) { return sha256(salt + "|" + token).slice(0, 24); }

  // Build side: hashes for "a|b|~c,d" accepted list
  function hashAccept(salt, accept) {
    return String(accept).split("|").map(a => hashToken(salt, tokens(a.trim())));
  }
  // Browser side: does this typed answer match one of the hashes?
  function check(salt, input, hashes) {
    if (!String(input || "").trim() || !hashes) return false;
    const cands = [norm(input), "~" + sortedNorm(input)];
    return cands.some(t => hashes.includes(hashToken(salt, t)));
  }

  const api = { sha256, norm, sortedNorm, hashAccept, check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuestCheck = api;
})(typeof self !== "undefined" ? self : this);
