(() => {
  const hexInput = document.getElementById('hexInput');
  const rgbaInput = document.getElementById('rgbaInput');
  const nativePicker = document.getElementById('nativePicker');
  const pickerRing = document.getElementById('pickerRing');
  const alphaRange = document.getElementById('alphaRange');
  const alphaLabel = document.getElementById('alphaLabel');
  const rIn = document.getElementById('rIn');
  const gIn = document.getElementById('gIn');
  const bIn = document.getElementById('bIn');
  const aIn = document.getElementById('aIn');
  const errMsg = document.getElementById('errMsg');
  const swatchFill = document.getElementById('swatchFill');
  const swatchHexLabel = document.getElementById('swatchHexLabel');
  const wcagWhite = document.getElementById('wcagWhite');
  const wcagBlack = document.getElementById('wcagBlack');
  const outRgba = document.getElementById('outRgba');
  const outCss4 = document.getElementById('outCss4');
  const outHex6 = document.getElementById('outHex6');
  const outHex8 = document.getElementById('outHex8');
  const outHsla = document.getElementById('outHsla');

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const toByteHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');

  let state = { r: 16, g: 185, b: 129, a: 0.85 };

  function resolveNamedColor(raw) {
    if (!raw || !/^[a-z]+$/i.test(raw)) return null;
    const probe = document.createElement('span');
    probe.style.color = '';
    probe.style.color = raw;
    if (!probe.style.color) return null;
    document.body.appendChild(probe);
    const computed = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    const m = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
  }

  function parseAnyColor(raw, preserveAlpha = true) {
    const s = raw.trim();
    if (!s) return null;
    // Match rgb() / rgba()
    const rgbMatch = s.match(
      /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/i
    );
    if (rgbMatch) {
      let a = state.a;
      if (rgbMatch[4] !== undefined) {
        a = rgbMatch[4].endsWith('%') ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
      }
      return {
        r: clamp(+rgbMatch[1], 0, 255),
        g: clamp(+rgbMatch[2], 0, 255),
        b: clamp(+rgbMatch[3], 0, 255),
        a: clamp(Number.isFinite(a) ? a : 1, 0, 1),
      };
    }

    // Match hex #RGB, #RGBA, #RRGGBB, #RRGGBBAA
    const h = s.startsWith('#') ? s.slice(1) : s;
    if (/^[0-9a-f]{3,4}$/i.test(h)) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? +(parseInt(h[3] + h[3], 16) / 255).toFixed(2) : (preserveAlpha ? state.a : 1);
      return { r, g, b, a };
    }
    if (/^[0-9a-f]{6}$/i.test(h)) {
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: preserveAlpha ? state.a : 1,
      };
    }
    if (/^[0-9a-f]{8}$/i.test(h)) {
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: +(parseInt(h.slice(6, 8), 16) / 255).toFixed(2),
      };
    }

    const named = resolveNamedColor(s);
    if (named) return { ...named, a: preserveAlpha ? state.a : named.a };
    return null;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h /= 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  function luminance(r, g, b) {
    const conv = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * conv(r) + 0.7152 * conv(g) + 0.0722 * conv(b);
  }

  function contrastRatio(fg, bgVal) {
    const a = fg.a;
    const cr = fg.r * a + bgVal * (1 - a);
    const cg = fg.g * a + bgVal * (1 - a);
    const cb = fg.b * a + bgVal * (1 - a);
    const l1 = luminance(cr, cg, cb);
    const l2 = bgVal === 255 ? 1 : 0;
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function render(source) {
    const { r, g, b, a } = state;
    const alphaRounded = Number(a.toFixed(2));
    const alphaPct = Math.round(alphaRounded * 100);
    const hex6 = `#${toByteHex(r)}${toByteHex(g)}${toByteHex(b)}`;
    const hex8 = `${hex6}${toByteHex(alphaRounded * 255)}`;
    const rgbaStr = `rgba(${r}, ${g}, ${b}, ${alphaRounded})`;
    const css4Str = `rgb(${r} ${g} ${b} / ${alphaPct}%)`;
    const [h, s, l] = rgbToHsl(r, g, b);

    if (source !== 'hex') hexInput.value = hex6;
    if (source !== 'rgba') rgbaInput.value = rgbaStr;
    if (source !== 'picker') nativePicker.value = hex6;
    if (pickerRing) pickerRing.style.background = hex6;
    if (source !== 'channels') {
      rIn.value = r;
      gIn.value = g;
      bIn.value = b;
      aIn.value = alphaRounded;
    }
    alphaRange.value = alphaPct;
    alphaLabel.textContent = `${alphaPct}% (${alphaRounded})`;

    swatchFill.style.background = rgbaStr;
    swatchHexLabel.textContent = hex8.toUpperCase();
    outRgba.textContent = rgbaStr;
    outCss4.textContent = css4Str;
    outHex6.textContent = hex6;
    outHex8.textContent = hex8;
    outHsla.textContent = `hsla(${h}, ${s}%, ${l}%, ${alphaRounded})`;

    const cW = contrastRatio(state, 255);
    const cB = contrastRatio(state, 0);
    wcagWhite.textContent = `vs #FFFFFF: ${cW.toFixed(2)}:1 (${cW >= 4.5 ? 'AA' : cW >= 3 ? 'AA Large' : 'Low'})`;
    wcagBlack.textContent = `vs #000000: ${cB.toFixed(2)}:1 (${cB >= 4.5 ? 'AA' : cB >= 3 ? 'AA Large' : 'Low'})`;
    errMsg.textContent = '';
  }

  hexInput.addEventListener('input', () => {
    const parsed = parseAnyColor(hexInput.value, true);
    if (!parsed) {
      errMsg.textContent = 'Enter #RGB, #RRGGBB, #RRGGBBAA, CSS color name, or rgba(...).';
      return;
    }
    state = parsed;
    render('hex');
  });

  rgbaInput.addEventListener('input', () => {
    const parsed = parseAnyColor(rgbaInput.value, false);
    if (!parsed) {
      errMsg.textContent = 'Invalid RGB/RGBA syntax. Example: rgba(16, 185, 129, 0.75)';
      return;
    }
    state = parsed;
    render('rgba');
  });

  nativePicker.addEventListener('input', () => {
    const parsed = parseAnyColor(nativePicker.value, true);
    if (parsed) { state = parsed; render('picker'); }
  });

  alphaRange.addEventListener('input', () => {
    state.a = Number(alphaRange.value) / 100;
    render('alpha');
  });

  [rIn, gIn, bIn, aIn].forEach((el) => {
    el.addEventListener('input', () => {
      state = {
        r: clamp(parseInt(rIn.value || '0', 10) || 0, 0, 255),
        g: clamp(parseInt(gIn.value || '0', 10) || 0, 0, 255),
        b: clamp(parseInt(bIn.value || '0', 10) || 0, 0, 255),
        a: clamp(parseFloat(aIn.value || '1') || 0, 0, 1),
      };
      render('channels');
    });
  });

  document.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const parsed = parseAnyColor(btn.dataset.color, false);
      if (parsed) {
        state = parsed;
        render('chip');
      }
    });
  });

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.target);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent);
        const prev = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = prev; }, 1200);
      } catch {
        errMsg.textContent = 'Clipboard permission blocked; select and copy the value manually.';
      }
    });
  });

  render('init');
})();
