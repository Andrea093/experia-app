import React from 'react'
import { createPortal } from 'react-dom'
import { BADGES, useStore, dismissNotif, nav, redeemPresenceCode } from '../store/store.jsx'
import { supabase } from '../lib/supabaseClient.js'

// --- Responsive hook ---
const useMobile = (bp = 768) => {
  const [mob, setMob] = React.useState(() => window.innerWidth < bp);
  React.useEffect(() => {
    let t;
    const h = () => { clearTimeout(t); t = setTimeout(() => setMob(window.innerWidth < bp), 80); };
    window.addEventListener('resize', h, { passive: true });
    return () => { window.removeEventListener('resize', h); clearTimeout(t); };
  }, [bp]);
  return mob;
};

// --- Icon wrapper ---
const IP = {fill:'none',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round'};
const Sv = ({children,s=20,c='currentColor',...r}) =>
  React.createElement('svg',{width:s,height:s,viewBox:'0 0 24 24',stroke:c,...IP,...r},children);

const HomeIc=({s,c})=><Sv s={s} c={c}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path d="M9 22V12h6v10"/></Sv>;
const BookIc=({s,c})=><Sv s={s} c={c}><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></Sv>;
const GameIc=({s,c})=><Sv s={s} c={c}><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></Sv>;
const FileIc=({s,c})=><Sv s={s} c={c}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></Sv>;
const UserIc=({s,c})=><Sv s={s} c={c}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></Sv>;
const LockIc=({s,c})=><Sv s={s} c={c}><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></Sv>;
const CheckIc=({s,c})=><Sv s={s} c={c}><path d="M20 6L9 17l-5-5"/></Sv>;
const PlayIc=({s,c})=><Sv s={s} c={c} fill={c} stroke="none"><polygon points="5,3 19,12 5,21"/></Sv>;
const ArrowRIc=({s,c})=><Sv s={s} c={c}><path d="M5 12h14M12 5l7 7-7 7"/></Sv>;
const ArrowLIc=({s,c})=><Sv s={s} c={c}><path d="M19 12H5M12 19l-7-7 7-7"/></Sv>;
const ChevRIc=({s,c})=><Sv s={s} c={c}><path d="M9 18l6-6-6-6"/></Sv>;
const StarIc=({s,c})=><Sv s={s} c={c} fill={c} stroke="none"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></Sv>;
const TrophyIc=({s,c})=><Sv s={s} c={c}><path d="M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18"/><path d="M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20 17 22"/><path d="M18 2H6v7a6 6 0 1012 0V2z"/></Sv>;
const ZapIc=({s,c})=><Sv s={s} c={c} fill={c} stroke="none"><polygon points="13,2 3,14 12,14 11,22 21,10 12,10"/></Sv>;
const AwardIc=({s,c})=><Sv s={s} c={c}><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></Sv>;
const BellIc=({s,c})=><Sv s={s} c={c}><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></Sv>;
const LogOutIc=({s,c})=><Sv s={s} c={c}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></Sv>;
const ClockIc=({s,c})=><Sv s={s} c={c}><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></Sv>;
const XIc=({s,c})=><Sv s={s} c={c}><path d="M18 6L6 18M6 6l12 12"/></Sv>;
const PlusIc=({s,c})=><Sv s={s} c={c}><path d="M12 5v14M5 12h14"/></Sv>;
const TrashIc=({s,c})=><Sv s={s} c={c}><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></Sv>;
const EditIc=({s,c})=><Sv s={s} c={c}><path d="M17 3a2.83 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5z"/></Sv>;
const MenuIc=({s,c})=><Sv s={s} c={c}><path d="M3 12h18M3 6h18M3 18h18"/></Sv>;
const TargetIc=({s,c})=><Sv s={s} c={c}><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></Sv>;
const SettingsIc=({s,c})=><Sv s={s} c={c}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></Sv>;
const BarIc=({s,c})=><Sv s={s} c={c}><path d="M12 20V10M18 20V4M6 20v-4"/></Sv>;
const UsersIc=({s,c})=><Sv s={s} c={c}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></Sv>;
const GripIc=({s,c})=><Sv s={s} c={c} fill={c}><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></Sv>;
const MapIc=({s,c})=><Sv s={s} c={c}><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></Sv>;
const SchoolIc=({s,c})=><Sv s={s} c={c}><rect x="3" y="9" width="18" height="13" rx="2"/><path d="M3 9l9-6 9 6"/><path d="M9 22v-8h6v8"/></Sv>;
const UploadIc=({s,c})=><Sv s={s} c={c}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></Sv>;
const SunIc=({s,c})=><Sv s={s} c={c}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></Sv>;
const MsgIc=({s,c})=><Sv s={s} c={c}><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></Sv>;
const MoonIc=({s,c})=><Sv s={s} c={c}><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></Sv>;
const PaletteIc=({s,c})=><Sv s={s} c={c}><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.69-.76 1.69-1.69 0-.44-.17-.83-.44-1.13-.27-.3-.43-.7-.43-1.13a1.69 1.69 0 011.69-1.69h2A5.5 5.5 0 0022 11c0-4.97-4.5-9-10-9z"/></Sv>;

// --- Button ---
const Btn = ({children, variant='primary', size='md', onClick, disabled, full, style:sx={}}) => {
  const base = {display:'inline-flex',alignItems:'center',justifyContent:'center',gap:8,fontFamily:'var(--font)',
    fontWeight:600,border:'none',cursor:'pointer',borderRadius:'var(--r-md)',
    transition:'transform .2s var(--ease-out), box-shadow .2s var(--ease-out), background .2s var(--ease-out), filter .2s var(--ease-out)',
    ...(disabled?{opacity:.5,pointerEvents:'none'}:{}), ...(full?{width:'100%'}:{})};
  const sizes = {sm:{padding:'8px 16px',fontSize:13},md:{padding:'11px 22px',fontSize:14},lg:{padding:'14px 32px',fontSize:16}};
  const vars = {
    primary:{background:'var(--gradient-orange)',color:'#fff',boxShadow:'var(--sh-orange)'},
    secondary:{background:'var(--bg-alt)',color:'var(--text)'},
    outline:{background:'transparent',color:'var(--orange)',boxShadow:'inset 0 0 0 2px var(--orange)'},
    ghost:{background:'transparent',color:'var(--muted)'},
    gradient:{background:'var(--gradient)',color:'#fff',boxShadow:'var(--sh-purple)'},
    white:{background:'#fff',color:'#1A1A2E',boxShadow:'var(--sh-sm)'},
    danger:{background:'var(--error)',color:'#fff'},
  };
  const hovShadow = {
    primary:'0 10px 28px -8px rgba(232,115,44,.55)',
    gradient:'0 10px 28px -8px rgba(123,63,160,.5)',
  };
  const [hov,setH] = React.useState(false);
  return <button onClick={onClick} disabled={disabled} className="btn-press"
    onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}
    style={{...base,...sizes[size],...vars[variant],
      transform:hov&&!disabled?'translateY(-1.5px)':'none',
      filter:hov&&!disabled?'brightness(1.05)':'none',
      boxShadow:hov&&!disabled?(hovShadow[variant]||'var(--sh-md)'):(vars[variant].boxShadow||'none'),
      ...sx}}>{children}</button>;
};

// --- Progress Ring ---
const ProgressRing = ({pct=0, size=56, sw=4, color='var(--orange)'}) => {
  const r=(size-sw)/2, c=2*Math.PI*r, off=c-(pct/100)*c;
  return <svg width={size} height={size} style={{transform:'rotate(-90deg)'}}>
    <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--border)" strokeWidth={sw}/>
    <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={sw}
      strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round"
      style={{transition:'stroke-dashoffset .8s ease'}}/>
  </svg>;
};

// --- Progress Bar ---
const ProgressBar = ({pct=0, h=8, color='var(--orange)', bg='var(--border)'}) =>
  <div style={{width:'100%',height:h,borderRadius:h,background:bg,overflow:'hidden'}}>
    <div style={{height:'100%',borderRadius:h,width:pct+'%',transition:'width .8s var(--ease-out)',
      background:color==='var(--orange)'?'var(--gradient-orange)':color}}/>
  </div>;

// --- Skeleton loader ---
const Skeleton = ({w='100%', h=14, r, circle=false, style:sx={}}) =>
  <div className="skeleton" aria-hidden="true" style={{width:circle?h:w,height:h,
    borderRadius:circle?'50%':(r??'var(--r-sm)'),flexShrink:0,...sx}}/>;

// --- Skeleton de tarjeta (loading state genérico) ---
const SkeletonCard = ({lines=3}) =>
  <div style={{padding:20,borderRadius:'var(--r-lg)',border:'1px solid var(--border)',background:'var(--white)',
    display:'flex',flexDirection:'column',gap:12}}>
    <div style={{display:'flex',alignItems:'center',gap:12}}>
      <Skeleton circle h={40}/>
      <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
        <Skeleton w="55%" h={12}/>
        <Skeleton w="35%" h={10}/>
      </div>
    </div>
    {Array.from({length:lines},(_,i)=><Skeleton key={i} w={`${92-i*14}%`} h={10}/>)}
  </div>;

// --- Animated Number ---
const AnimNum = ({value, duration=600}) => {
  const [disp, setDisp] = React.useState(0);
  const dispRef = React.useRef(0);
  dispRef.current = disp;
  React.useEffect(()=>{
    let start=null, from=dispRef.current, rafId;
    const step=ts=>{if(!start)start=ts;const p=Math.min((ts-start)/duration,1);
      setDisp(Math.round(from+(value-from)*p));if(p<1)rafId=requestAnimationFrame(step);};
    rafId=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(rafId);
  },[value]);
  return <span>{disp}</span>;
};

// --- XP Toast ---
const XPToast = ({amount, onDone}) => {
  React.useEffect(()=>{const t=setTimeout(onDone,2200);return()=>clearTimeout(t);},[]);
  return <div style={{position:'fixed',top:80,right:24,zIndex:9999,
    background:'var(--orange)',
    color:'#fff',padding:'12px 24px',borderRadius:14,fontWeight:700,fontSize:18,
    animation:'xpPop 2.2s ease-out forwards',boxShadow:'0 4px 20px rgba(232,115,44,.4)',
    display:'flex',alignItems:'center',gap:8}}>
    <ZapIc s={20} c="#fff"/> +{amount} XP
  </div>;
};

// --- Badge Toast ---
const BadgeToast = ({bid, onDone}) => {
  const b = BADGES[bid];
  React.useEffect(()=>{const t=setTimeout(onDone,3000);return()=>clearTimeout(t);},[]);
  if(!b) return null;
  return <div style={{position:'fixed',top:140,right:24,zIndex:9999,
    background:'var(--white)',padding:'16px 24px',borderRadius:16,fontWeight:600,fontSize:15,
    animation:'xpPop 3s ease-out forwards',boxShadow:'var(--sh-xl)',
    display:'flex',alignItems:'center',gap:12,border:'2px solid var(--orange-bg)'}}>
    <span style={{fontSize:32}}>{b.icon}</span>
    <div><div style={{fontSize:11,color:'var(--orange)',fontWeight:700,textTransform:'uppercase',letterSpacing:1}}>Nueva insignia</div>{b.name}</div>
  </div>;
};

// --- Confetti ---
const Confetti = ({onDone}) => {
  const [pcs] = React.useState(()=>Array.from({length:40},(_,i)=>({
    l:Math.random()*100, dl:Math.random()*.6, dur:1.5+Math.random()*2,
    c:['#E8732C','#7B3FA0','#10B981','#F59E0B','#3B82F6','#EC4899'][Math.floor(Math.random()*6)],
    sz:5+Math.random()*7, round:Math.random()>.5
  })));
  React.useEffect(()=>{const t=setTimeout(onDone,3500);return()=>clearTimeout(t);},[]);
  return <div style={{position:'fixed',inset:0,pointerEvents:'none',zIndex:10000}}>
    {pcs.map((p,i)=><div key={i} style={{position:'absolute',left:p.l+'%',top:-20,
      width:p.sz,height:p.sz*1.2,backgroundColor:p.c,borderRadius:p.round?'50%':'2px',
      animation:`confetti ${p.dur}s ${p.dl}s ease-in forwards`}}/>)}
  </div>;
};

// --- Notification Manager ---
const NotifManager = () => {
  const notifs = useStore(s=>s.notifications);
  return <>
    {notifs.map(n => n.type==='xp'
      ? <XPToast key={n.id} amount={n.amount} onDone={()=>dismissNotif(n.id)}/>
      : n.type==='badge'
      ? <BadgeToast key={n.id} bid={n.bid} onDone={()=>dismissNotif(n.id)}/>
      : null
    )}
  </>;
};

// --- Modal ---
// `closeOnBackdrop`: por defecto true (comportamiento histórico). En false, el
// clic fuera NO cierra — para formularios largos donde un clic despistado le
// borraría el trabajo al usuario. Ahí la única salida es la X, que el llamador
// puede interceptar en `onClose` para pedir confirmación.
const Modal = ({open,onClose,title,children,width=560,closeOnBackdrop=true}) => {
  const isMobile = useMobile();
  React.useEffect(() => {
    if (open) { document.body.style.overflow = 'hidden'; }
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  if(!open) return null;
  return <div onClick={closeOnBackdrop ? onClose : undefined} style={{position:'fixed',inset:0,zIndex:5000,
    background:'rgba(15,15,30,.45)',backdropFilter:'blur(10px) saturate(1.2)',WebkitBackdropFilter:'blur(10px) saturate(1.2)',
    display:'flex',alignItems:isMobile?'flex-end':'center',justifyContent:'center',animation:'fadeIn .2s ease'}}>
    <div onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" style={{background:'var(--white)',
      borderRadius:isMobile?'24px 24px 0 0':'var(--r-xl)',
      maxWidth:isMobile?'100%':width,
      width:isMobile?'100%':'92%',
      maxHeight:isMobile?'92vh':'85vh',
      overflow:'auto',animation:isMobile?'sheetIn .35s var(--ease-out)':'modalIn .3s var(--ease-out)',boxShadow:'var(--sh-xl)'}}>
      {title && <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',
        padding:'18px 24px',borderBottom:'1px solid var(--border)',position:'sticky',top:0,zIndex:1,
        background:'var(--glass-bg)',backdropFilter:'blur(12px)',WebkitBackdropFilter:'blur(12px)'}}>
        <h3 style={{fontSize:18,fontWeight:700}}>{title}</h3>
        <button onClick={onClose} aria-label="Cerrar" style={{background:'var(--bg-alt)',border:'none',cursor:'pointer',padding:6,
          borderRadius:8,display:'flex',minWidth:32,minHeight:32,alignItems:'center',justifyContent:'center',
          transition:'background .2s, transform .2s'}}
          onMouseEnter={e=>{e.currentTarget.style.background='var(--border)';e.currentTarget.style.transform='rotate(90deg)'}}
          onMouseLeave={e=>{e.currentTarget.style.background='var(--bg-alt)';e.currentTarget.style.transform='none'}}>
          <XIc s={20} c="var(--muted)"/></button>
      </div>}
      <div style={{padding:isMobile?'20px 20px 32px':24}}>{children}</div>
    </div>
  </div>;
};

// --- Badge Card ---
const BadgeCard = ({bid, earned=false, size='md'}) => {
  const b=BADGES[bid]; if(!b) return null;
  const sz=size==='sm'?48:size==='lg'?80:64;
  return <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:8,
    opacity:earned?1:.35,filter:earned?'none':'grayscale(1)',transition:'all .3s'}}>
    <div style={{width:sz,height:sz,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',
      fontSize:sz*.42,background:earned?'var(--orange-bg)':'var(--bg-alt)',
      border:earned?'2px solid var(--orange-light)':'2px solid var(--border)',
      animation:earned?'badgePop .5s ease':'none'}}>
      {b.icon}
    </div>
    <span style={{fontSize:11,fontWeight:600,color:earned?'var(--dark)':'var(--subtle)',textAlign:'center',maxWidth:80}}>
      {b.name}
    </span>
  </div>;
};

// --- Stat Card (for hero banner) ---
const StatChip = ({icon,label,value,color='var(--orange-light)'}) =>
  <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:2,
    background:'rgba(255,255,255,.15)',borderRadius:12,padding:'12px 16px',minWidth:80,backdropFilter:'blur(4px)'}}>
    <span style={{color,fontSize:18}}>{icon}</span>
    <span style={{fontSize:22,fontWeight:800,color:'#fff'}}>{value}</span>
    <span style={{fontSize:10,fontWeight:600,color:'rgba(255,255,255,.7)',textTransform:'uppercase',letterSpacing:1}}>{label}</span>
  </div>;

// --- Stagger wrapper ---
const Stagger = ({children, delay=60}) =>
  <>{React.Children.map(children,(child,i)=>
    child ? React.cloneElement(child,{style:{...child.props.style,animation:`fadeUp .45s ${i*delay}ms ease both`}}) : null
  )}</>;

// --- Logo component (CSS — no image file needed) ---
const LogoImg = ({ h=34, w=null, onDark=false }) => (
  <img
    src="/logo-ceinfes.png"
    alt="CEINFES"
    className={onDark ? undefined : 'logo-img'}
    style={{
      width: w || h * 5,
      height: 'auto',
      display: 'inline-block',
      userSelect: 'none',
      imageRendering: 'auto',
      filter: onDark ? 'brightness(0) invert(1)' : 'none',
    }}
  />
);

// --- Checklist desplegable (dropdown con checkboxes) ---
// items: [{ id, label }]
// stateOf(item) -> 'all' | 'some' | 'none'  (controla checked / indeterminate)
// onToggle(item, nextActive) -> void
const ChecklistItem = ({ item, state, onToggle, accent }) => {
  const ref = React.useRef(null);
  React.useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some'; }, [state]);
  const checked = state === 'all';
  return (
    <label style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 10px', borderRadius:8,
      cursor:'pointer', fontSize:13, color:'var(--dark)', transition:'background .12s' }}
      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-alt)'}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
      <input ref={ref} type="checkbox" checked={checked} onChange={() => onToggle(item, !checked)}
        style={{ accentColor: accent, width:15, height:15, flexShrink:0 }} />
      <span style={{ fontWeight: state === 'none' ? 400 : 600 }}>{item.label}</span>
    </label>
  );
};

const ChecklistDropdown = ({ label, items, stateOf, onToggle, width=260, accent='var(--success)', emptyText='Sin opciones', disabled=false, buttonStyle={} }) => {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState(null);
  const btnRef = React.useRef(null);
  const panelRef = React.useRef(null);

  const place = React.useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const margin = 8;
    // Mantener el panel dentro de la ventana (horizontal)
    const left = Math.max(margin, Math.min(r.left, window.innerWidth - width - margin));
    // Si no cabe abajo, abrir hacia arriba
    const below = window.innerHeight - r.bottom;
    const openUp = below < 260 && r.top > below;
    setPos({ left, top: openUp ? undefined : r.bottom + 6, bottom: openUp ? (window.innerHeight - r.top + 6) : undefined });
  }, [width]);

  const toggle = () => {
    if (disabled) return;
    if (!open) place();
    setOpen(o => !o);
  };

  React.useEffect(() => {
    if (!open) return;
    const onScroll = (e) => { if (panelRef.current && panelRef.current.contains(e.target)) return; setOpen(false); };
    const onResize = () => setOpen(false);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onResize); };
  }, [open]);

  return (
    <div style={{ position:'relative', display:'inline-block' }}>
      <button ref={btnRef} type="button" disabled={disabled} onClick={toggle}
        style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'8px 14px', borderRadius:10,
          border:'1.5px solid var(--border)', background:'var(--white)', color:'var(--text-sec)',
          fontFamily:'var(--font)', fontSize:13, fontWeight:600, cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? .6 : 1, whiteSpace:'nowrap', transition:'border-color .15s',
          ...(open ? { borderColor: accent } : {}), ...buttonStyle }}>
        {label}
        <span style={{ display:'inline-block', transform: open ? 'rotate(90deg)' : 'rotate(0deg)', transition:'transform .15s' }}>
          <ChevRIc s={14} c="var(--muted)" />
        </span>
      </button>
      {open && pos && createPortal(
        <>
          <div onClick={() => setOpen(false)} style={{ position:'fixed', inset:0, zIndex:1000 }} />
          <div ref={panelRef} style={{ position:'fixed', left:pos.left, top:pos.top, bottom:pos.bottom, zIndex:1001, width,
            maxHeight:320, overflowY:'auto', background:'var(--white)', border:'1px solid var(--border)',
            borderRadius:12, boxShadow:'var(--sh-lg)', padding:6 }}>
            {items.length === 0
              ? <div style={{ padding:'10px 12px', fontSize:12, color:'var(--subtle)' }}>{emptyText}</div>
              : items.map(it => (
                  <ChecklistItem key={it.id} item={it} state={stateOf(it)} onToggle={onToggle} accent={accent} />
                ))
            }
          </div>
        </>,
        document.body
      )}
    </div>
  );
};

// --- Image uploader (sube a Supabase Storage y devuelve la URL pública) ---
// Reutilizable: el padre recibe la URL en onUploaded(url) y la guarda donde
// corresponda (p. ej. en el passage de un quiz o en una sección de imagen).
// Valida y sube una imagen; devuelve la URL pública. Lanza Error con un mensaje
// listo para mostrar. La comparten ImageUploader y el botón de imagen de RichInput.
const uploadImageFile = async (file, { bucket = 'attachments', folder = 'passage-images' } = {}) => {
  if (!file.type.startsWith('image/')) throw new Error('El archivo debe ser una imagen');
  if (file.size > 10 * 1024 * 1024) throw new Error('Máximo 10 MB por imagen');
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${folder}/${Date.now()}_${safe}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type });
  if (error) {
    console.error('uploadImageFile:', error);
    throw new Error('No se pudo subir la imagen. Revisa el bucket de Storage.');
  }
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};

const ImageUploader = ({ value, onUploaded, label = 'Subir imagen', bucket = 'attachments', folder = 'passage-images', compact = false }) => {
  const [uploading, setUploading] = React.useState(false);
  const [err, setErr] = React.useState('');
  const fileRef = React.useRef(null);

  const pick = () => fileRef.current?.click();

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite re-subir el mismo archivo
    if (!file) return;
    setErr(''); setUploading(true);
    try {
      onUploaded?.(await uploadImageFile(file, { bucket, folder }));
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} style={{ display: 'none' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" onClick={pick} disabled={uploading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10,
            border: '1.5px dashed var(--purple)', background: 'var(--purple-bg)', color: 'var(--purple)',
            cursor: uploading ? 'wait' : 'pointer', fontFamily: 'var(--font)', fontSize: 13, fontWeight: 600,
            opacity: uploading ? .6 : 1 }}>
          <UploadIc s={15} c="var(--purple)" /> {uploading ? 'Subiendo…' : label}
        </button>
        {value && !compact && (
          <img src={value} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
        )}
      </div>
      {err && <span style={{ fontSize: 12, color: 'var(--error)' }}>{err}</span>}
    </div>
  );
};

// ── Texto enriquecido ligero (sin librerías) ──────────────────────────────
// Markup mínimo, almacenado como texto plano en challenge_data:
//   **negrilla**            → <strong>
//   {{#e8732c|texto}}       → color (hex 3–8 díg.)
//   \( x^2 \)               → fórmula en línea (LaTeX, KaTeX)
//   \[ \frac{a}{b} \]       → fórmula centrada en su propia línea
//   ![texto alt|ancho](url) → imagen (ancho en px opcional; solo http/https)
// Las fórmulas NO usan $…$ a propósito: el banco y las preguntas existentes
// usan "$" para pesos ("$5.000") y se habrían convertido en fórmulas.
// El renderizador respeta espacios y saltos de línea (whiteSpace: pre-wrap).
const RICH_COLORS = ['#E8732C', '#DC2626', '#2563EB', '#059669', '#7C3AED', '#111827'];

// --- Ampliar imágenes y tablas sin salir de la plataforma (nov 2026) ---
// Antes las imágenes de las preguntas eran enlaces con target="_blank": en el
// celular, tocar una gráfica abría otra pestaña y el estudiante "se salía" de
// la clase en vivo. Ahora se amplían en una capa encima (Escape o ✕ cierra),
// con lupa para verlas a su tamaño real: varias gráficas se veían borrosas
// porque se mostraban reducidas. zIndex 6000: sobre los modales (5000) y el
// tutor (150). El clic NO se propaga: dentro de un botón de opción, ampliar
// la imagen no cuenta como responder.
const ZOOM_STEPS = [1, 1.6, 2.4, 3.5];
const ZoomOverlay = ({ onClose, children, label }) => {
  const [step, setStep] = React.useState(0);
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const scale = ZOOM_STEPS[step];
  const btn = { minWidth: 44, height: 44, borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'var(--font)',
    fontSize: 16, fontWeight: 800, background: 'rgba(255,255,255,.16)', color: '#fff' };
  const stop = (e) => e.stopPropagation();
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label || 'Vista ampliada'} onClick={(e) => { e.stopPropagation(); onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 6000, background: 'rgba(8,8,14,.92)', display: 'flex', flexDirection: 'column' }}>
      <div onClick={stop} style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '10px 12px', flexShrink: 0 }}>
        <span style={{ flex: 1, color: 'rgba(255,255,255,.75)', fontSize: 13, fontWeight: 600 }}>
          {scale > 1 ? 'Desliza para recorrer' : 'Usa la lupa para ver más de cerca'}
        </span>
        <button type="button" style={{ ...btn, opacity: step === 0 ? .4 : 1 }} disabled={step === 0}
          onClick={() => setStep(s => Math.max(0, s - 1))} aria-label="Alejar">−</button>
        <button type="button" style={{ ...btn, opacity: step === ZOOM_STEPS.length - 1 ? .4 : 1 }} disabled={step === ZOOM_STEPS.length - 1}
          onClick={() => setStep(s => Math.min(ZOOM_STEPS.length - 1, s + 1))} aria-label="Acercar">🔍+</button>
        <button type="button" style={{ ...btn, background: 'var(--orange)' }} onClick={onClose} aria-label="Cerrar">✕</button>
      </div>
      <div onClick={stop} style={{ flex: 1, minHeight: 0, overflow: 'auto', WebkitOverflowScrolling: 'touch', padding: 12, display: 'flex' }}>
        <div style={{ margin: 'auto', width: `${scale * 100}%`, maxWidth: scale > 1 ? 'none' : '100%', flexShrink: 0 }}>
          {children(scale)}
        </div>
      </div>
    </div>,
    document.body
  );
};

// Imagen que se amplía al tocarla. `style` es el de la miniatura.
// Muchas gráficas del banco son pequeñas (algunas de ~200 px, recortadas de los
// Word): a ancho completo se estiraban hasta 4 veces y se veían borrosas. Si el
// estilo pide width:'100%', no se agranda más de 1,6× su tamaño real.
const MAX_UPSCALE = 1.6;
const ZoomImg = ({ src, alt = '', style, hint = true }) => {
  const [open, setOpen] = React.useState(false);
  const [natW, setNatW] = React.useState(0);
  const close = React.useCallback(() => setOpen(false), []);
  if (!src) return null;
  const openIt = (e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); };
  const capped = natW && style?.width === '100%'
    ? { width: `min(100%, ${Math.round(natW * MAX_UPSCALE)}px)`, marginLeft: 'auto', marginRight: 'auto' } : null;
  return (
    <>
      <span role="button" tabIndex={0} title="Toca para ampliar" onClick={openIt}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openIt(e); }}
        style={{ position: 'relative', display: 'block', cursor: 'zoom-in', lineHeight: 0 }}>
        <img src={src} alt={alt} loading="lazy" onLoad={(e) => setNatW(e.currentTarget.naturalWidth)}
          style={{ ...style, ...capped, display: 'block' }} />
        {hint && (
          <span aria-hidden="true" style={{ position: 'absolute', right: 6, bottom: 6, padding: '3px 7px', borderRadius: 8, lineHeight: 1.2,
            background: 'rgba(17,17,30,.72)', color: '#fff', fontSize: 11, fontWeight: 700, pointerEvents: 'none' }}>🔍 Ampliar</span>
        )}
      </span>
      {open && (
        <ZoomOverlay onClose={close} label={alt || 'Imagen ampliada'}>
          {() => <img src={src} alt={alt} style={{ display: 'block', width: '100%', height: 'auto', background: '#fff', borderRadius: 8 }} />}
        </ZoomOverlay>
      )}
    </>
  );
};

// Bloque (una tabla) que se puede abrir en grande: en la capa ampliada se
// vuelve a pintar con letra más grande según la lupa, sobre blanco fijo.
const ZoomBox = ({ children, label = 'Tabla' }) => {
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  return (
    <div>
      {children}
      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        style={{ marginTop: 4, padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--white)',
          color: 'var(--dark)', cursor: 'zoom-in', fontFamily: 'var(--font)', fontSize: 12, fontWeight: 700 }}>
        🔍 Ampliar {label.toLowerCase()}
      </button>
      {open && (
        <ZoomOverlay onClose={close} label={label}>
          {(scale) => (
            <div style={{ background: '#fff', color: '#1A1A2E', borderRadius: 12, padding: 16, overflowX: 'auto',
              fontSize: Math.round(18 * scale), '--white': '#fff', '--dark': '#1A1A2E', '--border': '#D4D4DC', '--text': '#1A1A2E' }}>
              {children}
            </div>
          )}
        </ZoomOverlay>
      )}
    </div>
  );
};

// KaTeX (+ su CSS y fuentes) se descarga solo la primera vez que se pinta una
// fórmula: quien nunca ve una no paga el peso (~280 KB). Excluido del precaché.
let katexPromise = null;
const loadKatex = () => katexPromise ||= Promise.all([
  import('katex'), import('katex/dist/katex.min.css'),
]).then(([m]) => m.default || m);

const MathTeX = ({ tex, display = false }) => {
  const [html, setHtml] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    loadKatex().then(k => {
      if (!alive) return;
      // throwOnError:false → una fórmula mal escrita se pinta en rojo, no rompe la pregunta.
      setHtml(k.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [tex, display]);
  const base = { whiteSpace: 'normal' };
  if (html == null) return <code style={{ ...base, fontSize: '.9em', opacity: .7 }}>{tex}</code>;
  return display
    ? <span style={{ ...base, display: 'block', overflowX: 'auto', overflowY: 'hidden', margin: '8px 0', textAlign: 'center' }} dangerouslySetInnerHTML={{ __html: html }} />
    : <span style={base} dangerouslySetInnerHTML={{ __html: html }} />;
};

// Convierte el markup en nodos React (anidamiento vía recursión).
// Imagen: URL absoluta o ruta del propio sitio ("/preguntas/…": figuras del
// banco intercaladas en el enunciado, ver scripts/banco-preguntas/matematicas.py).
const RICH_RE = /\*\*([\s\S]+?)\*\*|\{\{(#[0-9a-fA-F]{3,8})\|([\s\S]+?)\}\}|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|!\[([^\]\n]*)\]\((https?:\/\/[^\s)]+|\/[^\s)/][^\s)]*)\)/;
const parseRich = (text) => {
  if (text == null || text === '') return null;
  const out = [];
  let rest = String(text), key = 0, m;
  while ((m = RICH_RE.exec(rest))) {
    if (m.index > 0) out.push(rest.slice(0, m.index));
    if (m[1] !== undefined) out.push(<strong key={key++}>{parseRich(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<span key={key++} style={{ color: m[2] }}>{parseRich(m[3])}</span>);
    else if (m[4] !== undefined) out.push(<MathTeX key={key++} tex={m[4].trim()} />);
    else if (m[5] !== undefined) out.push(<MathTeX key={key++} tex={m[5].trim()} display />);
    else {
      const [alt, w] = m[6].split('|');
      const width = parseInt(w, 10);
      out.push(<ZoomImg key={key++} src={m[7]} alt={alt || ''}
        style={{ display: 'block', maxWidth: '100%', width: width > 0 ? width : undefined, maxHeight: width > 0 ? undefined : 320,
          objectFit: 'contain', borderRadius: 8, margin: '8px 0' }} />);
    }
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) out.push(rest);
  return out;
};

// Renderiza texto con el markup y respetando espacios/saltos de línea.
const RichText = ({ children, as = 'span', style, ...rest }) => {
  const Tag = as;
  return <Tag style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...style }} {...rest}>{parseRich(children)}</Tag>;
};

// Enunciado de pregunta con TABLAS: dos o más líneas seguidas con columnas
// separadas por "|" (p. ej. "Tamaño | Diámetro | Altura") se dibujan como
// tabla real, con la primera fila como encabezado. El resto del texto va con
// RichText. Así una tabla del banco (o escrita por el tutor) se ve bien en la
// ruta, en la clase en vivo y en el panel del profesor, sin cambiar el
// formato guardado (sigue siendo texto plano dentro de `question`).
// El "|" dentro del markup de color {{#hex|texto}}, de una fórmula (|x|,
// \left| … \right|) o de una imagen ![alt|ancho](url) no cuenta como columna:
// esos tramos se apartan antes de partir la línea y se devuelven después.
const TABLE_PROTECT = /\{\{#[0-9a-fA-F]{3,8}\|[\s\S]*?\}\}|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|!\[[^\]\n]*\]\([^)\s]*\)/g;
const tableCells = (line) => {
  const saved = [];
  const masked = line.replace(TABLE_PROTECT, s => { saved.push(s); return `\u0000${saved.length - 1}\u0000`; });
  if (!masked.includes('|')) return null;
  const cells = masked.split(/\s*\|\s*/).map(c => c.replace(/\u0000(\d+)\u0000/g, (_, i) => saved[+i]).trim());
  return cells.length >= 2 ? cells : null;
};
const splitTables = (text) => {
  const blocks = [];
  let buf = [], rows = [];
  const flushText = () => { if (buf.length) { blocks.push({ text: buf.join('\n') }); buf = []; } };
  const flushRows = () => {
    if (rows.length >= 2) { flushText(); blocks.push({ rows }); }
    else if (rows.length) buf.push(...rows.map(r => r.raw));
    rows = [];
  };
  String(text || '').split('\n').forEach(line => {
    const cells = tableCells(line);
    if (cells) rows.push({ cells, raw: line });
    else { flushRows(); buf.push(line); }
  });
  flushRows(); flushText();
  return blocks;
};
const QuestionText = ({ children, as = 'div', style, ...rest }) => {
  const blocks = splitTables(children);
  if (!blocks.some(b => b.rows)) return <RichText as={as} style={style} {...rest}>{children}</RichText>;
  const cell = { padding: '7px 12px', border: '1px solid var(--border)', textAlign: 'left', verticalAlign: 'top' };
  return (
    <div {...rest} style={{ marginBottom: style?.marginBottom }}>
      {blocks.map((b, i) => b.rows ? (
        <div key={i} style={{ margin: '10px 0 12px', fontSize: 14 }}><ZoomBox label="Tabla"><div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', minWidth: 0, fontSize: '1em', color: 'var(--dark)', background: 'var(--white)' }}>
            <thead>
              <tr>{b.rows[0].cells.map((c, j) => (
                // Tinte translúcido (no var(--bg-alt)): en los temas oscuros
                // --bg-alt es claro y el texto del encabezado no se leía.
                <th key={j} style={{ ...cell, background: 'rgba(127,127,127,.18)', color: 'var(--dark)', fontWeight: 800 }}><RichText>{c}</RichText></th>
              ))}</tr>
            </thead>
            <tbody>
              {b.rows.slice(1).map((r, k) => (
                <tr key={k}>{r.cells.map((c, j) => (
                  <td key={j} style={{ ...cell, fontWeight: j === 0 ? 700 : 500 }}><RichText>{c}</RichText></td>
                ))}</tr>
              ))}
            </tbody>
          </table>
        </div></ZoomBox></div>
      ) : (
        <RichText key={i} as={as === 'div' ? 'div' : as} style={{ ...style, marginBottom: 0 }}>{b.text}</RichText>
      ))}
    </div>
  );
};

// Campo de edición con mini-barra de formato (Negrilla + colores). Envuelve la
// selección con el markup correspondiente. `multiline` usa <textarea>. La barra
// aparece al enfocar. Los botones usan onMouseDown+preventDefault para no perder
// la selección del campo.
// Además: "∑ Fórmula" abre un editor de ecuaciones (LaTeX con paleta de
// símbolos y vista previa) e inserta \( … \) / \[ … \]; "🖼️ Imagen" sube una
// imagen y la inserta como ![imagen](url) donde está el cursor. Si el texto
// tiene fórmulas o imágenes, debajo del campo se ve cómo quedará.
const FORMULA_PALETTE = [
  { group: 'Básico', items: [
    ['a/b', '\\frac{a}{b}', 'Fracción'], ['√', '\\sqrt{x}', 'Raíz cuadrada'], ['ⁿ√', '\\sqrt[n]{x}', 'Raíz n-ésima'],
    ['x²', '^{2}', 'Potencia'], ['x₁', '_{1}', 'Subíndice'], ['×', '\\times', 'Por'], ['÷', '\\div', 'Dividido'],
    ['·', '\\cdot', 'Punto'], ['±', '\\pm', 'Más o menos'], ['≤', '\\leq', 'Menor o igual'], ['≥', '\\geq', 'Mayor o igual'],
    ['≠', '\\neq', 'Diferente'], ['≈', '\\approx', 'Aproximado'], ['°', '^{\\circ}', 'Grados'], ['%', '\\%', 'Porcentaje'],
    ['( )', '\\left( x \\right)', 'Paréntesis que se ajustan'], ['|x|', '\\left| x \\right|', 'Valor absoluto'],
    ['{ sist.', '\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}', 'Sistema de ecuaciones'],
    ['txt', '\\text{ texto }', 'Texto normal dentro de la fórmula'],
  ] },
  { group: 'Griego', items: [
    ['π', '\\pi'], ['θ', '\\theta'], ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['Δ', '\\Delta'],
    ['λ', '\\lambda'], ['μ', '\\mu'], ['σ', '\\sigma'], ['ρ', '\\rho'], ['ω', '\\omega'], ['Ω', '\\Omega'],
  ] },
  { group: 'Cálculo y geometría', items: [
    ['∞', '\\infty', 'Infinito'], ['Σ', '\\sum_{i=1}^{n}', 'Sumatoria'], ['∫', '\\int_{a}^{b}', 'Integral'],
    ['lim', '\\lim_{x \\to 0}', 'Límite'], ['f′', "f'(x)", 'Derivada'], ['v⃗', '\\vec{v}', 'Vector'],
    ['∠', '\\angle', 'Ángulo'], ['△', '\\triangle', 'Triángulo'], ['⊥', '\\perp', 'Perpendicular'], ['∥', '\\parallel', 'Paralelo'],
    ['sin', '\\sin', 'Seno'], ['cos', '\\cos', 'Coseno'], ['log', '\\log', 'Logaritmo'],
  ] },
  { group: 'Química y física', items: [
    ['H₂O', '\\mathrm{H_2O}', 'Fórmula química (subíndices)'], ['→', '\\rightarrow', 'Reacción'], ['⇌', '\\rightleftharpoons', 'Equilibrio'],
    ['↑', '\\uparrow', 'Gas que se libera'], ['↓', '\\downarrow', 'Precipitado'], ['⁺', '^{+}', 'Carga positiva'], ['⁻', '^{-}', 'Carga negativa'],
    ['m/s', '\\,\\mathrm{m/s}', 'Unidades'], ['×10ⁿ', '\\times 10^{3}', 'Notación científica'],
  ] },
];

const FormulaPanel = ({ initial, initialDisplay, onInsert, onCancel }) => {
  const [tex, setTex] = React.useState(initial || '');
  const [display, setDisplay] = React.useState(!!initialDisplay);
  const [group, setGroup] = React.useState(0);
  const taRef = React.useRef(null);
  React.useEffect(() => { taRef.current?.focus(); }, []);

  const insertSnippet = (snip) => {
    const el = taRef.current;
    const s = el?.selectionStart ?? tex.length, e = el?.selectionEnd ?? s;
    const next = tex.slice(0, s) + snip + tex.slice(e);
    setTex(next);
    requestAnimationFrame(() => { const el2 = taRef.current; if (!el2) return; el2.focus(); el2.selectionStart = el2.selectionEnd = s + snip.length; });
  };

  const tab = (on) => ({ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontFamily: 'var(--font)', fontSize: 11, fontWeight: 700,
    background: on ? 'var(--purple)' : 'transparent', color: on ? '#fff' : 'var(--muted)' });

  return (
    <div style={{ padding: 10, borderBottom: '1px solid var(--border)', background: 'var(--bg-alt)', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {FORMULA_PALETTE.map((g, i) => <button key={g.group} type="button" onClick={() => setGroup(i)} style={tab(group === i)}>{g.group}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {FORMULA_PALETTE[group].items.map(([label, snip, title]) => (
          <button key={label} type="button" title={title || snip} onClick={() => insertSnippet(snip)}
            style={{ minWidth: 30, height: 28, padding: '0 7px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--white)',
              cursor: 'pointer', fontSize: 13, color: 'var(--dark)', fontFamily: 'var(--font)' }}>{label}</button>
        ))}
      </div>
      <textarea ref={taRef} value={tex} onChange={e => setTex(e.target.value)} rows={2}
        placeholder="Escribe la fórmula o usa los botones. Ej.: x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}"
        style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1.5px solid var(--border)', outline: 'none',
          fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13, resize: 'vertical', background: 'var(--white)', color: 'var(--dark)' }} />
      <div style={{ minHeight: 40, padding: '8px 10px', borderRadius: 8, background: 'var(--white)', border: '1px dashed var(--border)', color: 'var(--dark)', fontSize: 16 }}>
        {tex.trim() ? <MathTeX tex={tex.trim()} display={display} /> : <span style={{ fontSize: 12, color: 'var(--subtle)' }}>Aquí se ve cómo quedará la fórmula</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-sec)', cursor: 'pointer', flex: 1 }}>
          <input type="checkbox" checked={display} onChange={e => setDisplay(e.target.checked)} />
          Centrada en su propia línea (fórmulas grandes)
        </label>
        <button type="button" onClick={onCancel}
          style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--white)', cursor: 'pointer', fontFamily: 'var(--font)', fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Cancelar</button>
        <button type="button" disabled={!tex.trim()} onClick={() => onInsert(tex.trim(), display)}
          style={{ padding: '6px 14px', borderRadius: 8, border: 'none', background: 'var(--purple)', color: '#fff', cursor: tex.trim() ? 'pointer' : 'not-allowed',
            opacity: tex.trim() ? 1 : .5, fontFamily: 'var(--font)', fontSize: 12, fontWeight: 700 }}>Insertar fórmula</button>
      </div>
    </div>
  );
};

const RICH_PREVIEW_RE = /\\\(|\\\[|!\[[^\]\n]*\]\(/;

const RichInput = ({ value, onChange, multiline = false, rows = 2, placeholder, style, autoFocus }) => {
  const ref = React.useRef(null);
  const fileRef = React.useRef(null);
  const selRef = React.useRef({ s: 0, e: 0 });
  const [focused, setFocused] = React.useState(false);
  const [formula, setFormula] = React.useState(null); // { tex, display } mientras el panel está abierto
  const [uploading, setUploading] = React.useState(false);
  const [imgErr, setImgErr] = React.useState('');

  const saveSel = () => {
    const el = ref.current; const len = (value || '').length;
    selRef.current = { s: el?.selectionStart ?? len, e: el?.selectionEnd ?? len };
  };
  // Reemplaza la selección guardada por `text` y deja el cursor al final.
  const insertAtSel = (text) => {
    const v = value || ''; const { s, e } = selRef.current;
    onChange(v.slice(0, s) + text + v.slice(e));
    requestAnimationFrame(() => {
      const el = ref.current; if (!el) return;
      el.focus(); el.selectionStart = el.selectionEnd = s + text.length;
    });
  };

  const openFormula = () => {
    saveSel();
    // Si la selección ya es una fórmula, se abre para editarla.
    const sel = (value || '').slice(selRef.current.s, selRef.current.e).trim();
    const m = sel.match(/^\\\(([\s\S]*)\\\)$/) || sel.match(/^\\\[([\s\S]*)\\\]$/);
    setFormula({ tex: m ? m[1].trim() : '', display: !!m && sel.startsWith('\\[') });
  };
  const insertFormula = (tex, display) => {
    setFormula(null);
    insertAtSel(display ? `\\[ ${tex} \\]` : `\\( ${tex} \\)`);
  };

  const pickImage = () => { saveSel(); setImgErr(''); fileRef.current?.click(); };
  const handleImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      const v = value || ''; const { s } = selRef.current;
      // En un campo de varias líneas la imagen va en su propia línea.
      const pre = multiline && s > 0 && v[s - 1] !== '\n' ? '\n' : '';
      const post = multiline && v[selRef.current.e] !== undefined && v[selRef.current.e] !== '\n' ? '\n' : '';
      insertAtSel(`${pre}![imagen](${url})${post}`);
    } catch (err) {
      setImgErr(err.message);
    } finally {
      setUploading(false);
    }
  };

  const wrap = (before, after) => {
    const el = ref.current; if (!el) return;
    const s = el.selectionStart ?? (value || '').length;
    const e = el.selectionEnd ?? s;
    const v = value || '';
    const hadSel = e > s;
    const sel = hadSel ? v.slice(s, e) : 'texto';
    const next = v.slice(0, s) + before + sel + after + v.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      const el2 = ref.current; if (!el2) return;
      el2.focus();
      el2.selectionStart = s + before.length;
      el2.selectionEnd = s + before.length + sel.length;
    });
  };

  const Tag = multiline ? 'textarea' : 'input';
  const fieldStyle = {
    padding: '8px 10px', border: 'none', outline: 'none', width: '100%', boxSizing: 'border-box',
    fontFamily: 'var(--font)', fontSize: 13, background: 'transparent', resize: multiline ? 'vertical' : 'none',
    lineHeight: 1.5, ...(multiline ? { minHeight: 40 } : {}),
  };
  const swatchBtn = (bg) => ({
    width: 18, height: 18, borderRadius: 5, border: '1px solid rgba(0,0,0,.15)', cursor: 'pointer',
    background: bg, padding: 0, flexShrink: 0,
  });

  const toolBtn = { height: 22, padding: '0 8px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--white)', cursor: 'pointer',
    fontFamily: 'var(--font)', fontSize: 12, fontWeight: 700, color: 'var(--dark)', whiteSpace: 'nowrap' };
  const showPreview = RICH_PREVIEW_RE.test(value || '');

  return (
    <div style={{ border: '1.5px solid var(--border)', borderRadius: 8, background: 'var(--white)', overflow: 'hidden', ...style }}>
      <input ref={fileRef} type="file" accept="image/*" onChange={handleImage} style={{ display: 'none' }} />
      {(focused || formula || uploading) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderBottom: '1px solid var(--border)', background: 'var(--bg-alt)', flexWrap: 'wrap' }}>
          <button type="button" onMouseDown={e => { e.preventDefault(); wrap('**', '**'); }} title="Negrilla"
            style={{ width: 24, height: 22, borderRadius: 5, border: '1px solid var(--border)', background: 'var(--white)', cursor: 'pointer', fontWeight: 800, fontSize: 13, color: 'var(--dark)' }}>B</button>
          <span style={{ width: 1, height: 16, background: 'var(--border)' }} />
          {RICH_COLORS.map(c => (
            <button key={c} type="button" onMouseDown={e => { e.preventDefault(); wrap(`{{${c}|`, '}}'); }} title={`Color ${c}`} style={swatchBtn(c)} />
          ))}
          <span style={{ width: 1, height: 16, background: 'var(--border)' }} />
          <button type="button" onMouseDown={e => { e.preventDefault(); openFormula(); }} title="Insertar fórmula o ecuación" style={toolBtn}>∑ Fórmula</button>
          <button type="button" onMouseDown={e => { e.preventDefault(); pickImage(); }} disabled={uploading} title="Insertar imagen donde está el cursor"
            style={{ ...toolBtn, opacity: uploading ? .6 : 1, cursor: uploading ? 'wait' : 'pointer' }}>{uploading ? '⏳ Subiendo…' : '🖼️ Imagen'}</button>
          <span style={{ fontSize: 10, color: 'var(--subtle)', marginLeft: 2 }}>selecciona texto y aplica</span>
        </div>
      )}
      {formula && (
        <FormulaPanel initial={formula.tex} initialDisplay={formula.display}
          onInsert={insertFormula} onCancel={() => { setFormula(null); ref.current?.focus(); }} />
      )}
      <Tag ref={ref} value={value || ''} placeholder={placeholder} autoFocus={autoFocus}
        {...(multiline ? { rows } : {})}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={fieldStyle} />
      {imgErr && <div style={{ padding: '0 10px 6px', fontSize: 12, color: 'var(--error)' }}>{imgErr}</div>}
      {showPreview && (
        <div style={{ padding: '8px 10px', borderTop: '1px dashed var(--border)', background: 'var(--bg-alt)' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--subtle)', textTransform: 'uppercase', letterSpacing: .6, marginBottom: 4 }}>Así lo verá el estudiante</div>
          <QuestionText style={{ fontSize: 14, color: 'var(--dark)', lineHeight: 1.5 }}>{value}</QuestionText>
        </div>
      )}
    </div>
  );
};

// --- File uploader (sube cualquier archivo a Supabase Storage y devuelve la
// URL pública + metadatos) — para material descargable dentro de una lección. ---
const FileUploader = ({ value, valueName, onUploaded, label = 'Subir archivo', bucket = 'attachments', folder = 'lesson-files', accept, maxSizeMB = 20, compact = false }) => {
  const [uploading, setUploading] = React.useState(false);
  const [err, setErr] = React.useState('');
  const fileRef = React.useRef(null);

  const pick = () => fileRef.current?.click();

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite re-subir el mismo archivo
    if (!file) return;
    if (file.size > maxSizeMB * 1024 * 1024) { setErr(`Máximo ${maxSizeMB} MB por archivo`); return; }
    setErr(''); setUploading(true);
    try {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${folder}/${Date.now()}_${safe}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(path);
      onUploaded?.({ url: publicUrl, name: file.name, size: file.size, type: file.type });
    } catch (e2) {
      console.error('FileUploader:', e2);
      setErr('No se pudo subir el archivo. Revisa el bucket de Storage.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <input ref={fileRef} type="file" accept={accept} onChange={handleFile} style={{ display: 'none' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" onClick={pick} disabled={uploading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10,
            border: '1.5px dashed var(--purple)', background: 'var(--purple-bg)', color: 'var(--purple)',
            cursor: uploading ? 'wait' : 'pointer', fontFamily: 'var(--font)', fontSize: 13, fontWeight: 600,
            opacity: uploading ? .6 : 1 }}>
          <UploadIc s={15} c="var(--purple)" /> {uploading ? 'Subiendo…' : label}
        </button>
        {value && !compact && (
          <a href={value} target="_blank" rel="noreferrer" title={valueName || value}
            style={{ fontSize: 12, color: 'var(--muted)', textDecoration: 'underline', maxWidth: 220,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            📎 {valueName || value}
          </a>
        )}
      </div>
      {err && <span style={{ fontSize: 12, color: 'var(--error)' }}>{err}</span>}
    </div>
  );
};

// --- Candado de código presencial: bloquea un nodo hasta que el estudiante
// ingrese el código que el profe generó/dijo en clase (Modo Aula en Vivo lo
// usa como referencia de UX) ---
const PresenceGate = ({ mod, nodeId }) => {
  const [code, setCode] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const submit = async () => {
    if (!code.trim() || loading) return;
    setLoading(true); setError('');
    try {
      const ok = await redeemPresenceCode(nodeId, code.trim());
      if (!ok) setError('Código incorrecto o vencido. Verifica con tu profe.');
    } catch (err) {
      setError('No se pudo validar el código. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 40, textAlign: 'center', maxWidth: 380, margin: '0 auto' }}>
      <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--orange-bg)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
        <LockIc s={26} c="var(--orange)" />
      </div>
      <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--dark)', marginBottom: 6 }}>
        {mod?.title || 'Contenido bloqueado'}
      </h3>
      <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 20 }}>
        Este contenido requiere que estés en el salón de clase. Pídele el código a tu profe para continuar.
      </p>
      <input
        value={code}
        onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }}
        placeholder="Código de 6 dígitos"
        inputMode="numeric"
        autoFocus
        style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)',
          fontSize: 20, letterSpacing: 4, textAlign: 'center', fontWeight: 700, color: 'var(--dark)',
          marginBottom: 10, boxSizing: 'border-box' }}
      />
      {error && <p style={{ color: 'var(--error)', fontSize: 13, margin: '0 0 10px' }}>{error}</p>}
      <Btn variant="primary" full onClick={submit} disabled={loading || code.trim().length < 4}>
        {loading ? 'Validando...' : 'Desbloquear'}
      </Btn>
      <div style={{ marginTop: 10 }}>
        <Btn variant="ghost" size="sm" onClick={() => nav('map')}>Volver al mapa</Btn>
      </div>
    </div>
  );
};

export {
  useMobile, LogoImg, ChecklistDropdown, ImageUploader, FileUploader, RichText, QuestionText, RichInput, ZoomImg, ZoomBox,
  HomeIc, BookIc, GameIc, FileIc, UserIc, LockIc, CheckIc, PlayIc, ArrowRIc, ArrowLIc,
  ChevRIc, StarIc, TrophyIc, ZapIc, AwardIc, BellIc, LogOutIc, ClockIc, XIc, PlusIc,
  TrashIc, EditIc, MenuIc, TargetIc, SettingsIc, BarIc, UsersIc, GripIc, MapIc,
  SchoolIc, UploadIc, SunIc, MoonIc, PaletteIc, MsgIc,
  Btn, ProgressRing, ProgressBar, AnimNum, Confetti, NotifManager, Modal, BadgeCard, StatChip, Stagger,
  XPToast, BadgeToast, Skeleton, SkeletonCard, PresenceGate,
};
