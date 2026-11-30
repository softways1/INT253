(function () {
  'use strict';

  function getCookie(name) {
    const cookies = document.cookie ? document.cookie.split(';') : [];
    for (let i = 0; i < cookies.length; i += 1) {
      const c = cookies[i].trim();
      if (c.startsWith(`${name}=`)) {
        return decodeURIComponent(c.substring(name.length + 1));
      }
    }
    return '';
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info', duration = 4500) {
    const stack = document.getElementById('toast-stack');
    if (!stack || !message) return;

    const dotColor =
      type === 'error'
        ? '#EF4444'
        : type === 'warning'
        ? '#F59E0B'
        : type === 'success'
        ? '#10B981'
        : '#9F85F5';

    const item = document.createElement('div');
    item.className = 'toast-item';
    item.setAttribute('role', 'status');
    item.innerHTML = `
      <span style="width:9px;height:9px;border-radius:9999px;background:${dotColor};margin-top:6px;flex-shrink:0;"></span>
      <div style="flex:1;line-height:1.45;">${escapeHtml(message)}</div>
      <button type="button" aria-label="Dismiss notification" style="background:none;border:none;color:#71717A;cursor:pointer;font-size:16px;line-height:1;padding:0 2px;">&times;</button>
    `;

    item.querySelector('button').addEventListener('click', () => item.remove());
    stack.appendChild(item);

    if (duration > 0) {
      setTimeout(() => {
        if (item.parentNode) item.remove();
      }, duration);
    }
  }

  function initScrollReveal() {
    const targets = document.querySelectorAll('.reveal-on-scroll');
    if (!targets.length) return;

    const revealVisible = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight;
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh + 80) {
          el.classList.add('is-visible');
        }
      });
    };

    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.02, rootMargin: '0px 0px 80px 0px' }
    );

    targets.forEach((el) => observer.observe(el));
    revealVisible();
    window.addEventListener('scroll', revealVisible, { passive: true });
  }

  function initMobileNavToggle() {
    const toggleBtn = document.getElementById('mobile-nav-toggle');
    const drawer = document.getElementById('mobile-nav-drawer');
    if (!toggleBtn || !drawer) return;

    toggleBtn.addEventListener('click', () => {
      const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
      toggleBtn.setAttribute('aria-expanded', String(!expanded));
      drawer.classList.toggle('hidden', expanded);
    });
  }

  function initAccordions() {
    document.querySelectorAll('[data-accordion-trigger]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-accordion-trigger');
        const panel = document.getElementById(targetId);
        if (!panel) return;
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        panel.classList.toggle('hidden', isOpen);
        const icon = btn.querySelector('[data-accordion-chevron]');
        if (icon) {
          icon.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(180deg)';
        }
      });
    });
  }

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inputId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(inputId);
        if (!input) return;
        const isPwd = input.type === 'password';
        input.type = isPwd ? 'text' : 'password';
        btn.setAttribute('aria-label', isPwd ? 'Hide password' : 'Show password');
        const eyeOpen = btn.querySelector('[data-eye-open]');
        const eyeClosed = btn.querySelector('[data-eye-closed]');
        if (eyeOpen && eyeClosed) {
          eyeOpen.classList.toggle('hidden', isPwd);
          eyeClosed.classList.toggle('hidden', !isPwd);
        }
      });
    });
  }

  function evaluatePasswordStrength(val) {
    let score = 0;
    if (val.length >= 8) score += 1;
    if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score += 1;
    if (/\d/.test(val)) score += 1;
    if (/[^A-Za-z0-9]/.test(val) || val.length >= 12) score += 1;
    return score;
  }

  function initStrengthMeters() {
    document.querySelectorAll('[data-strength-source]').forEach((input) => {
      const meterId = input.getAttribute('data-strength-source');
      const meter = document.getElementById(meterId);
      if (!meter) return;

      const bars = meter.querySelectorAll('.strength-bar');
      const labelEl = meter.querySelector('[data-strength-label]');

      const update = () => {
        const val = input.value || '';
        const score = val ? evaluatePasswordStrength(val) : 0;
        const colors = ['#E4E4E7', '#EF4444', '#F59E0B', '#9F85F5', '#10B981'];
        const labels = ['Enter at least 8 characters', 'Weak password', 'Fair password', 'Good password', 'Strong password'];

        bars.forEach((bar, idx) => {
          bar.style.backgroundColor = idx < score ? colors[score] : '#EAEAEF';
        });
        if (labelEl) {
          labelEl.textContent = labels[score];
          labelEl.style.color = score === 0 ? '#71717A' : colors[score];
        }
      };

      input.addEventListener('input', update);
      update();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initScrollReveal();
    initMobileNavToggle();
    initAccordions();
    initPasswordToggles();
    initStrengthMeters();
  });

  window.TriageUI = {
    getCookie,
    escapeHtml,
    showToast,
  };
})();
