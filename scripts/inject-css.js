'use strict';
const fs = require('fs');

const NEW_CSS = `  <style>
    *,*::before,*::after{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
    html{font-size:15px}
    body{margin:0;background:#070809;color:#f0f4f8;font-family:'Outfit',sans-serif;min-height:100dvh;overscroll-behavior:none;-webkit-font-smoothing:antialiased}
    ::-webkit-scrollbar{width:0}
    .hidden{display:none!important}
    [data-page-loader][hidden]{display:none!important}
    [hidden]{display:none!important}
    button,input,select,textarea{font-family:inherit}
    a{text-decoration:none;color:inherit}

    :root{
      --bg:#070809;
      --s1:#0e1115;
      --s2:#151920;
      --s3:#1a1f28;
      --line:#1f252f;
      --line2:#283040;
      --g:#22c55e;
      --g-dim:rgba(34,197,94,.08);
      --g-bdr:rgba(34,197,94,.18);
      --g-text:#22c55e;
      --sky:#3b82f6;
      --sky-dim:rgba(59,130,246,.08);
      --sky-bdr:rgba(59,130,246,.18);
      --amber:#f59e0b;
      --amber-dim:rgba(245,158,11,.08);
      --amber-bdr:rgba(245,158,11,.18);
      --rose:#ef4444;
      --rose-dim:rgba(239,68,68,.08);
      --rose-bdr:rgba(239,68,68,.18);
      --purple:#8b5cf6;
      --purple-dim:rgba(139,92,246,.08);
      --purple-bdr:rgba(139,92,246,.18);
      --text:#f0f4f8;
      --text2:#566070;
      --text3:#2d3748;
      --ok:var(--g-text);
      --ok-dim:var(--g-dim);
      --ok-bdr:var(--g-bdr);
      --err:var(--rose);
      --mono:'Outfit',sans-serif;
    }

    .tt1{font-size:1.0625rem;font-weight:700;color:var(--text);letter-spacing:-.02em;line-height:1.3}
    .tt2{font-size:.9375rem;font-weight:600;color:var(--text);line-height:1.4}
    .tt3{font-size:.875rem;font-weight:500;color:var(--text)}
    .tb{font-size:.8125rem;color:var(--text2);line-height:1.6}
    .tl{font-size:.625rem;font-weight:600;color:var(--text3);letter-spacing:.08em;text-transform:uppercase}
    .tm{font-family:var(--mono);font-weight:600;color:var(--text)}
    .mono{font-family:var(--mono)!important}

    .page-wrap{display:flex;flex-direction:column;align-items:center;min-height:100dvh}
    .page-col{width:100%;max-width:400px;min-height:100dvh;display:flex;flex-direction:column}

    .card{background:var(--s1);border:1px solid var(--line);border-radius:12px}
    .inset{background:var(--s2);border:1px solid var(--line);border-radius:8px}

    .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:none;border-radius:8px;font-family:inherit;font-size:.875rem;font-weight:600;cursor:pointer;transition:opacity .12s,transform .08s;user-select:none;white-space:nowrap}
    .btn:active{transform:scale(.97)}
    .btn:disabled{opacity:.3;pointer-events:none}
    .btn-full{width:100%}
    .btn-h{height:44px;padding:0 18px}
    .btn-sm{height:32px;padding:0 12px;font-size:.8125rem;border-radius:7px}
    .btn-xs{height:26px;padding:0 9px;font-size:.75rem;border-radius:6px}
    .btn-icon{width:34px;height:34px;padding:0;border-radius:8px;flex-shrink:0;background:var(--s2);border:1px solid var(--line);color:var(--text2)}
    .btn-primary{background:var(--g-text);color:#020c06;font-weight:700;letter-spacing:-.01em}
    .btn-primary:hover{opacity:.9}
    .btn-sky{background:var(--sky-dim);border:1px solid var(--sky-bdr);color:var(--sky)}
    .btn-amber{background:var(--amber-dim);border:1px solid var(--amber-bdr);color:var(--amber)}
    .btn-rose{background:var(--rose-dim);border:1px solid var(--rose-bdr);color:var(--rose)}
    .btn-ghost{background:transparent;border:1px solid var(--line2);color:var(--text2)}
    .btn-ghost:hover{border-color:var(--line);color:var(--text)}
    .btn-purple{background:var(--purple-dim);border:1px solid var(--purple-bdr);color:var(--purple)}

    .inp{width:100%;background:var(--s2);border:1px solid var(--line);border-radius:8px;color:var(--text);font-family:inherit;font-size:.875rem;height:44px;padding:0 12px 0 36px;outline:none;transition:border-color .15s}
    .inp::placeholder{color:var(--text3)}
    .inp:focus{border-color:var(--g-bdr)}
    .inp-wrap{position:relative}
    .inp-ico{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--text3);font-size:12px;pointer-events:none}

    .field-row{display:flex;align-items:center;background:var(--s2);border:1px solid var(--line);border-radius:8px;transition:border-color .15s;overflow:hidden}
    .field-row:focus-within{border-color:var(--g-bdr)}
    .field-ico{width:40px;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:13px;flex-shrink:0}
    .field-inp{flex:1;height:44px;border:none;background:transparent;color:var(--text);font:400 .875rem 'Outfit',sans-serif;outline:none;padding-right:12px}
    .field-inp::placeholder{color:var(--text3)}

    .human-check{display:flex;align-items:center;gap:10px;padding:11px 13px;border:1px solid var(--line);border-radius:8px;background:var(--s2);cursor:pointer;transition:border-color .15s}
    .human-check:focus-within{border-color:var(--g-bdr)}
    .human-check.is-checked{border-color:var(--g-bdr);background:var(--g-dim)}
    .human-check input{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
    .human-check-box{width:20px;height:20px;flex-shrink:0;display:grid;place-items:center;border:1.5px solid var(--line2);border-radius:5px;background:var(--s3);color:transparent;transition:background .15s,border-color .15s}
    .human-check-box i{font-size:11px;opacity:0}
    .human-check-box .human-check-spinner{display:none}
    .human-check.is-verifying .human-check-box{border-color:var(--g-bdr);background:var(--g-dim);color:var(--g-text)}
    .human-check.is-verifying .human-check-box .human-check-spinner{display:block;opacity:1;animation:spin .8s linear infinite}
    .human-check input:checked+.human-check-box{border-color:var(--g-text);background:var(--g-text)}
    .human-check input:checked+.human-check-box .human-check-check{opacity:1;color:#020c06}
    @keyframes spin{to{transform:rotate(360deg)}}
    .human-check-copy{flex:1;color:var(--text2);font-size:.8125rem;font-weight:500}
    .human-check-brand{display:flex;align-items:center;flex-shrink:0}
    .human-check-brand img{width:22px;height:22px;border-radius:5px;display:block}

    .alert{display:flex;align-items:flex-start;gap:8px;border-radius:8px;padding:10px 12px;font-size:.8125rem;font-weight:500;line-height:1.5}
    .alert-r{background:var(--rose-dim);border:1px solid var(--rose-bdr);color:#fca5a5}
    .alert-g{background:var(--g-dim);border:1px solid var(--g-bdr);color:var(--g-text)}
    .alert i{flex-shrink:0;margin-top:1px;font-size:12px}

    .badge{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:5px;font-size:.6875rem;font-weight:600;white-space:nowrap;flex-shrink:0}
    .badge-g{background:var(--g-dim);border:1px solid var(--g-bdr);color:var(--g-text)}
    .badge-r{background:var(--rose-dim);border:1px solid var(--rose-bdr);color:var(--rose)}

    @keyframes sh{from{background-position:-400px 0}to{background-position:400px 0}}
    .sk{background:linear-gradient(90deg,var(--s1) 25%,var(--s2) 50%,var(--s1) 75%);background-size:800px 100%;animation:sh 1.4s infinite;border-radius:8px}
    @keyframes fu{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
    .fu{animation:fu .2s ease both}
    @keyframes bk{0%,100%{opacity:1}50%{opacity:.3}}
    .bk{animation:bk 1.6s ease-in-out infinite}
    @keyframes sp{0%,100%{opacity:.15;transform:scale(.7)}50%{opacity:1;transform:scale(1)}}

    /* ══ LOGIN SCREEN — CENTERED CARD ══ */
    #login-screen{
      position:fixed;inset:0;z-index:10;
      display:flex;align-items:center;justify-content:center;
      background:#070809;
      overflow-y:auto;
      padding:16px;
    }
    .login-inner{
      width:100%;max-width:360px;
      display:flex;flex-direction:column;
      gap:0;
    }
    /* Logo + wordmark di atas card */
    .login-branding{
      display:flex;align-items:center;gap:10px;
      padding:0 0 24px;
    }
    .login-eyebrow{display:none} /* hide chip */
    .login-h1{
      font-size:1.125rem;font-weight:800;color:var(--text);
      letter-spacing:-.03em;line-height:1;margin:0;
    }
    .login-h1 em{font-style:normal;color:var(--g-text)}
    .login-sub{display:none} /* hide tagline panjang — tidak perlu di auth */
    /* Card form */
    .login-form-panel{
      background:var(--s1);
      border:1px solid var(--line);
      border-radius:14px;
      padding:24px 22px 28px;
    }
    .auth-tab-bar{
      display:flex;
      background:var(--s2);
      border:1px solid var(--line);
      border-radius:8px;
      padding:3px;
      gap:3px;
      margin-bottom:22px;
    }
    .auth-tab-btn{
      flex:1;height:34px;border:none;
      background:transparent;
      color:var(--text2);
      font:600 .8125rem 'Outfit',sans-serif;
      cursor:pointer;
      border-radius:6px;
      transition:background .12s,color .12s;
    }
    .auth-tab-btn.active{
      background:var(--s3);
      color:var(--text);
    }
    .auth-tab-btn.active::after{display:none}

    /* ══ APP SCREEN ══ */
    #app-screen{display:flex;flex:1;flex-direction:column;background:var(--bg)}

    /* Topbar — slim, border only */
    .app-topbar{
      position:fixed;top:0;left:50%;transform:translateX(-50%);
      width:min(100%,400px);z-index:30;
      display:flex;align-items:center;justify-content:space-between;
      padding:0 14px;height:48px;
      background:rgba(7,8,9,.92);
      border-bottom:1px solid var(--line);
      backdrop-filter:blur(12px);
    }
    .app-topbar-brand{display:flex;align-items:center;gap:7px}
    .app-topbar-name{font-size:.875rem;font-weight:700;color:var(--text);letter-spacing:-.02em}
    .app-topbar-right{display:flex;align-items:center;gap:7px}
    .app-topbar-dot{width:5px;height:5px;border-radius:50%;background:var(--g-text)}

    #app-scroll-area{flex:1;overflow-y:auto;padding-top:48px;padding-bottom:68px}

    /* Balance hero — dikiri, angka besar */
    .balance-hero{
      padding:22px 16px 18px;
      border-bottom:1px solid var(--line);
    }
    .bal-label{
      font-size:.5rem;font-weight:700;color:var(--text3);
      letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px;
    }
    .bal-amount{display:flex;align-items:baseline;gap:4px;line-height:1}
    .bal-amount-currency{color:var(--g-text);font-size:.875rem;font-weight:600;padding-bottom:4px}
    #balance-display{font-size:2.25rem;font-weight:900;color:var(--text);letter-spacing:-.06em}
    .bal-stale{color:var(--amber);font-size:11px}
    .bal-breakdown{
      display:flex;gap:6px;margin-top:14px;
    }
    .bal-breakdown-item{
      flex:1;min-width:0;padding:9px 10px;
      border-radius:9px;
      background:var(--s1);
      border:1px solid var(--line);
    }
    .bal-breakdown-label{
      font-size:.5rem;font-weight:700;color:var(--text3);
      letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px;
      display:flex;align-items:center;gap:3px;
    }
    .bal-breakdown-value{
      font-family:var(--mono);font-size:.8125rem;font-weight:700;
      color:var(--text);letter-spacing:-.02em;
      display:flex;align-items:baseline;gap:3px;
    }
    .bal-breakdown-value .rp{color:var(--g-text);font-size:.5rem;font-weight:700}
    .bal-actions{display:flex;gap:7px;margin-top:14px}
    .bal-action-btn{
      flex:1;height:36px;
      border:1px solid var(--line);border-radius:8px;
      background:transparent;color:var(--text2);
      font:600 .75rem 'Outfit',sans-serif;cursor:pointer;
      display:flex;align-items:center;justify-content:center;gap:5px;
      transition:border-color .12s,color .12s;
    }
    .bal-action-btn:hover{border-color:var(--g-bdr);color:var(--g-text)}
    .bal-action-btn.top-up{
      background:var(--g-dim);border-color:var(--g-bdr);color:var(--g-text);
    }

    .h-line{height:1px;background:var(--line);margin:0 0 14px}

    /* Tab — pills style */
    .seg-tab{
      flex:1;height:30px;border:none;
      background:transparent;
      color:var(--text3);
      font:600 .75rem 'Outfit',sans-serif;cursor:pointer;
      border-radius:6px;
      transition:background .12s,color .12s;
    }
    .seg-tab.active{background:var(--s1);color:var(--text)}
    .tab-segment,.tab-pill,.tab-pill.active{display:flex;flex-wrap:wrap;gap:4px}
    #tab-container{
      padding:12px 14px 10px;
      display:flex;gap:3px;
      background:var(--s2);
      border-bottom:1px solid var(--line);
    }
    #tab-container .seg-tab{border-radius:6px}

    .search-wrap,.search-row{
      padding:10px 14px;
      position:sticky;top:48px;z-index:20;
      background:rgba(7,8,9,.95);
      backdrop-filter:blur(8px);
      border-bottom:1px solid var(--line);
    }
    .search-inp{
      width:100%;height:36px;
      background:var(--s2);border:1px solid var(--line);border-radius:7px;
      color:var(--text);font:400 .8125rem 'Outfit',sans-serif;
      padding:0 12px 0 32px;outline:none;transition:border-color .15s;
    }
    .search-inp:focus{border-color:var(--g-bdr)}
    .search-inp::placeholder{color:var(--text3)}
    .search-ico{position:absolute;left:26px;top:50%;transform:translateY(-50%);color:var(--text3);font-size:11px;pointer-events:none}
    .country-grid,#country-list{padding:10px 14px;display:flex;flex-direction:column;gap:1px}

    .section{padding:0 14px;margin-bottom:14px}
    .section-title{
      font-size:.5625rem;font-weight:700;color:var(--text3);
      letter-spacing:.1em;text-transform:uppercase;
      margin-bottom:9px;display:flex;align-items:center;gap:5px;
    }
    .section-title i{color:var(--g-text);font-size:10px}

    #active-orders-wrapper{padding:10px 14px 4px}
    #notif-banners{position:fixed;top:48px;left:50%;transform:translateX(-50%);width:min(100%,400px);z-index:28;display:flex;flex-direction:column;gap:4px;padding:8px 12px 0;pointer-events:none}

    /* Bottom nav — icon + small label, no pill wrapper */
    .bottom-nav{
      position:fixed;z-index:20;left:50%;bottom:0;transform:translateX(-50%);
      width:min(100%,400px);
      background:rgba(7,8,9,.96);
      border-top:1px solid var(--line);
      backdrop-filter:blur(16px);
      padding-bottom:max(6px,env(safe-area-inset-bottom));
    }
    .nav-pill{display:flex;padding:0}
    .bottom-nav a{
      flex:1;height:52px;
      display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
      color:var(--text3);text-decoration:none;
      font-size:.5rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;
      transition:color .15s;position:relative;
    }
    .bottom-nav a i{font-size:19px;line-height:1}
    .bottom-nav a.active{color:var(--text)}
    .bottom-nav a.active i{color:var(--g-text)}
    .bottom-nav a.active::after{
      content:'';position:absolute;top:0;left:50%;transform:translateX(-50%);
      width:20px;height:2px;background:var(--g-text);border-radius:0 0 3px 3px;
    }

    /* User page sections */
    .user-page{padding:16px 14px}
    .user-page-header{margin-bottom:18px}
    .user-page-title{font-size:1.0625rem;font-weight:800;color:var(--text);margin:0 0 3px;letter-spacing:-.03em}
    .user-page-subtitle{font-size:.8125rem;color:var(--text2);margin:0}
    .user-page-error{background:var(--rose-dim);border:1px solid var(--rose-bdr);border-radius:8px;padding:10px 12px;font-size:.8125rem;color:#fca5a5;margin-bottom:14px}

    /* History */
    .history-tabs,.history-tab-bar{
      display:flex;gap:1px;
      background:var(--line);border:1px solid var(--line);
      border-radius:8px;overflow:hidden;margin-bottom:12px;
    }
    .history-tab{flex:1;height:32px;border:none;background:var(--s2);color:var(--text2);font:600 .75rem 'Outfit',sans-serif;cursor:pointer}
    .history-tab.active{background:var(--s1);color:var(--text)}
    .history-list{overflow:hidden;border:1px solid var(--line);border-radius:10px;background:var(--s1)}
    .history-entry{padding:12px 14px;border-bottom:1px solid var(--line)}
    .history-entry:last-child{border-bottom:0}
    .history-entry-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:4px}
    .history-entry-title{color:var(--text);font-size:.875rem;font-weight:600}
    .history-entry-amount{font-family:var(--mono);font-size:.875rem;font-weight:700;color:var(--text);white-space:nowrap}
    .history-entry-meta{font-size:.75rem;color:var(--text3);line-height:1.4}
    .history-status{display:inline-flex;align-items:center;padding:2px 7px;border-radius:5px;font-size:.5625rem;font-weight:700;white-space:nowrap}
    .history-status.success,.status-completed{background:var(--g-dim);border:1px solid var(--g-bdr);color:var(--g-text)}
    .history-status.pending,.status-pending,.status-processing,.status-rejecting{background:var(--amber-dim);border:1px solid var(--amber-bdr);color:var(--amber)}
    .status-rejected,.status-cancelled{background:var(--rose-dim);border:1px solid var(--rose-bdr);color:var(--rose)}
    .history-empty{padding:32px 12px;text-align:center;color:var(--text3);font-size:.8125rem}
    .history-empty i{display:block;margin-bottom:8px;font-size:1.375rem;opacity:.5}

    /* Profile */
    .profile-card{overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--s1)}
    .profile-identity{display:flex;align-items:center;gap:13px;padding:16px 16px;border-bottom:1px solid var(--line)}
    .profile-avatar{
      width:42px;height:42px;
      display:flex;align-items:center;justify-content:center;
      border-radius:10px;
      background:linear-gradient(135deg,var(--g-dim),var(--s2));
      border:1px solid var(--g-bdr);
      color:var(--g-text);font-size:1.125rem;font-weight:800;flex-shrink:0;
    }
    .profile-identity-name{color:var(--text);font-size:.9375rem;font-weight:700;letter-spacing:-.02em}
    .profile-identity-email{margin-top:2px;color:var(--text3);font-size:.75rem}
    .profile-details{display:flex;flex-direction:column;padding:14px 16px;gap:14px}
    .profile-detail-label{margin-bottom:3px;color:var(--text3);font-size:.5rem;font-weight:700;text-transform:uppercase;letter-spacing:.1em}
    .profile-detail-value{color:var(--text2);font-size:.8125rem;font-family:var(--mono);overflow-wrap:anywhere}

    /* Promo overlay */
    .promo-overlay{display:none;position:fixed;inset:0;z-index:50;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.7)}
    .promo-overlay.show,.promo-overlay[style*="flex"]{display:flex}
    .promo-overlay.hidden{display:none!important}
    .promo-dialog{
      background:var(--s1);
      border:1px solid var(--line);
      border-radius:16px 16px 0 0;
      width:100%;max-width:400px;
      padding:20px 20px max(22px,env(safe-area-inset-bottom));
    }
    .promo-close{position:absolute;top:12px;right:12px;color:var(--text2)}
    .promo-title{font-size:1rem;font-weight:800;color:var(--text);margin:0 0 7px;letter-spacing:-.02em}
    .promo-description{font-size:.8125rem;color:var(--text2);line-height:1.6;margin:0 0 18px}
    .promo-options{display:flex;flex-direction:column;gap:7px}
    .promo-option{display:flex;align-items:center;gap:12px;padding:12px 13px;background:var(--s2);border:1px solid var(--line);border-radius:10px;color:inherit;text-decoration:none;transition:border-color .12s}
    .promo-option:hover,.promo-option:focus-visible{border-color:var(--g-bdr);outline:none}
    .promo-option-icon{width:36px;height:36px;border-radius:9px;background:var(--g-dim);border:1px solid var(--g-bdr);display:flex;align-items:center;justify-content:center;color:var(--g-text);font-size:15px;flex-shrink:0}
    .promo-option-copy{flex:1}
    .promo-option-title{margin-bottom:1px;color:var(--text);font-size:.8125rem;font-weight:600;display:block}
    .promo-option-description{color:var(--text2);font-size:.6875rem;line-height:1.4}
    .promo-option-arrow{color:var(--text3);font-size:10px}

    /* Math challenge */
    .math-challenge-overlay{z-index:100}
    .math-challenge-dialog{position:relative;width:100%;max-width:300px;padding:22px;border:1px solid var(--line);border-radius:14px;background:var(--s1)}
    .math-challenge-close{position:absolute;top:10px;right:10px;color:var(--text2)}
    .math-challenge-title{margin:0 32px 14px 0;color:var(--text);font-size:.9375rem;font-weight:700}
    .math-challenge-question{margin-bottom:12px;padding:14px;border:1px solid var(--line);border-radius:8px;background:var(--s2);color:var(--text);text-align:center;font-size:1.5rem;font-weight:800;font-family:var(--mono);letter-spacing:.04em}
    .math-challenge-input{width:100%;background:var(--s2);border:1px solid var(--line);border-radius:8px;color:var(--text);font-family:var(--mono);font-size:1.5rem;font-weight:700;height:56px;padding:0 14px;outline:none;text-align:center;transition:border-color .15s}
    .math-challenge-input:focus{border-color:var(--g-bdr)}
    .math-challenge-error{margin-top:8px;color:var(--rose);font-size:.75rem}

    #dialog-overlay.show{display:flex!important}

    /* Deposit chips */
    .deposit-chip{position:relative;background:var(--s2);border:1px solid var(--line);border-radius:9px;cursor:pointer;transition:border-color .12s,background .12s;font-weight:600;color:var(--text);display:flex;align-items:center;justify-content:center}
    .deposit-chip:hover,.deposit-chip.active{border-color:var(--g-bdr);background:var(--g-dim);color:var(--g-text)}
    .deposit-chip-bonus{position:absolute;top:-7px;right:-7px;background:var(--g-text);color:#020c06;font-size:.5rem;font-weight:800;padding:1px 5px;border-radius:20px;display:none}
    .deposit-preview-badge{background:var(--g-dim);border:1px solid var(--g-bdr);color:var(--g-text);font-size:.5625rem;font-weight:700;padding:2px 7px;border-radius:5px}
  </style>`;

let html = fs.readFileSync('public/index.html', 'utf8');
const start = html.indexOf('  <style>');
const end = html.indexOf('</style>', start) + 8;
html = html.slice(0, start) + NEW_CSS + html.slice(end);
fs.writeFileSync('public/index.html', html, 'utf8');
console.log('index.html CSS injected');
console.log('New CSS lines:', NEW_CSS.split('\n').length);
