'use client';
import {useEffect,useRef,useState,useMemo} from 'react';
import base from '../content/edition4.json';
import archive from '../content/archive.json';
import moments from '../content/moments.json';
import MusicPlayer, {type MusicPlayerHandle, type MusicTrack} from './music-player';
import {type MusicCue} from './music-cues';

const editions=[['inicio','Início'],['edicao1','1.ª edição'],['edicao2','2.ª edição'],['edicao3','3.ª edição'],['edicao4','4.ª edição'],['momentos','Momentos']];
const themes=[['contributos','Contributos'],['aprendizagens','Aprendizagens'],['agradecimentos','Agradecimentos'],['final','Final']];
const photoPaths:Record<string,string>={paulo:'./assets/photos/paulo-mesquita.webp',alexandre:'./assets/photos/alexandre.png',alexandra:'./assets/photos/alexandra-guerreiro.jpg',marco:'./assets/photos/marco-dias.png',camisola:'./assets/photos/camisola-claudio.jpg'};
const photoNames:Record<string,string>={paulo:'Paulo Mesquita',alexandre:'Alexandre',alexandra:'Alexandra Guerreiro',marco:'Marco Dias',camisola:'A camisola para o Cláudio'};
function Photo({person}:{person:string}){
 const src=photoPaths[person];
 if(!src)return <div className="portrait-name"><span>Paulo</span><strong>Mesquita</strong></div>;
 return <img className="person-photo" data-person={person} src={src} alt={photoNames[person]}/>;
}
function Sign(){return <span className="sign"><span>THE</span><span>FUTURE</span><span>IS NOW</span><small>2026</small></span>}
function chunksOf(paragraphs:string[]){
 const chunks:string[][]=[];let part:string[]=[],chars=0;
 for(const text of paragraphs){if(part.length&&chars+text.length>1050){chunks.push(part);part=[];chars=0}part.push(text);chars+=text.length}
 if(part.length)chunks.push(part);
 return chunks;
}
function makeDeck(data:any){
 const pages:any[]=[{kind:'cover',group:'edicao4',title:'4.ª edição',subtitle:data.period}];
 for(const g of data.groups){
  pages.push({kind:'question',group:g.id,title:g.title,question:g.question});
  for(const item of g.items){
   const chunks=chunksOf(item.paragraphs);
   chunks.forEach((paragraphs,index)=>pages.push({...item,kind:'text',group:g.id,groupTitle:g.title,paragraphs,part:index+1,parts:chunks.length,quote:index===chunks.length-1?item.quote:null,photo:g.id==='agradecimentos'?item.id:null}));
  }
 }
 const quoteIndex=data.closing.findIndex((text:string)=>/^A vida é para se viver\b/i.test(text));
 const closingText=quoteIndex<0?data.closing:data.closing.slice(0,quoteIndex);
 chunksOf(closingText).forEach(paragraphs=>pages.push({kind:'text',group:'final',title:data.closingTitle,paragraphs}));
 if(quoteIndex>=0){
  const ending=chunksOf(data.closing.slice(quoteIndex));
  ending.forEach((paragraphs,i)=>pages.push(i===0?{kind:'quote',group:'final',title:paragraphs[0],paragraphs:paragraphs.slice(1)}:{kind:'text',group:'final',title:data.closingTitle,paragraphs}));
 }
 pages.push({kind:'shirt',group:'final',title:'Uma surpresa para o Cláudio'});
 pages.push({kind:'team',group:'final',title:'Obrigado a todos!'});
 return pages;
}

export default function Presentation(){
 const [route,setRoute]=useState('inicio'),[index,setIndex]=useState(0),[musicOpen,setMusicOpen]=useState(false),[musicTrack,setMusicTrack]=useState<MusicTrack>('instrumental'),[playing,setPlaying]=useState(false),[notice,setNotice]=useState(''),[recapTime,setRecapTime]=useState(0);
 const [musicSession,setMusicSession]=useState(false),[musicRequest,setMusicRequest]=useState(0);
 const data:any=base;
 const shell=useRef<HTMLDivElement>(null),musicRef=useRef<MusicPlayerHandle>(null);
 const deck=useMemo(()=>makeDeck(data),[data]);
 const current=deck[Math.min(index,deck.length-1)];
 const musicCue:MusicCue=route==='momentos'?'momentos':route==='edicao4'?(current.group==='contributos'?'contributos':current.group==='aprendizagens'?'aprendizagens':current.group==='agradecimentos'?'agradecimentos':current.group==='final'?'final':'entrada'):route==='inicio'||route==='abertura'?'entrada':'contributos';
 const ppt=archive.slides[Math.min(index,12)];
 const paper=Math.min(index,3);
 const momentIndex=Math.min(index,moments.length-1);
 const moment=moments[momentIndex];
 const names=['Capa','O meu contributo','O que aprendi','Melhoria contínua'];
 function go(key:string,i=0){setPlaying(false);setRoute(key);setIndex(i);window.location.hash=key+(i?'/'+i:'');window.scrollTo({top:0,behavior:'instant' as ScrollBehavior})}
 function closeMusic(){setMusicOpen(false)}
 function endMusic(){musicRef.current?.stop();setMusicOpen(false);setMusicSession(false)}
 function startPresentation(skipOpening=false){musicRef.current?.start(!skipOpening);setMusicOpen(false);setMusicSession(true);setMusicRequest(request=>request+1);go(skipOpening?'edicao4':'abertura')}
 useEffect(()=>{if(musicSession&&route==='inicio')endMusic()},[route,musicSession]);
 function message(text:string){setNotice(text);setTimeout(()=>setNotice(''),6000)}
 useEffect(()=>{
  const hash=()=>{const [key,n]=window.location.hash.slice(1).split('/');setRoute(editions.some(x=>x[0]===key)||key==='abertura'?key:'inicio');setIndex(Math.max(0,Number.parseInt(n||'0',10)||0));setPlaying(false)};
  hash();window.addEventListener('hashchange',hash);
  return()=>{window.removeEventListener('hashchange',hash)};
 },[]);
 function step(dir:number){
  if(route==='inicio')startPresentation();
  else if(route==='abertura')go(dir>0?'edicao4':'inicio');
  else if(route==='edicao1'){if(index+dir<0)go('inicio');else if(index+dir>12)go('edicao2');else go(route,index+dir)}
  else if(route==='edicao2')go(dir>0?'edicao3':'edicao1',dir>0?0:12);
  else if(route==='edicao3'){if(index+dir<0)go('edicao2');else if(index+dir>3)go('edicao4');else go(route,index+dir)}
  else if(route==='edicao4'){if(index+dir<0)go('inicio');else if(index+dir>=deck.length)go('inicio');else go(route,index+dir)}
  else if(route==='momentos'){if(index+dir<0)go('edicao4',deck.length-1);else if(index+dir>=moments.length)go('inicio');else go(route,index+dir)}
 }
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]')||['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes((document.activeElement?.tagName)||''))return;if(e.key==='ArrowRight'){e.preventDefault();step(1)}if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}if(e.code==='Space'){const v=shell.current?.querySelector('video');if(v){e.preventDefault();v.paused?v.play():v.pause()}}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[route,index,deck.length]);
 const media={onPlay:()=>setPlaying(true),onPause:()=>setPlaying(false),onEnded:()=>setPlaying(false)};
 let position='The Future Is Now · 2026';
 if(route==='abertura')position='Abertura · 1 min 15 s';
 if(route==='edicao1')position=`${Math.min(index+1,13)} de 13 · ${ppt.title}`;
 if(route==='edicao2')position='A grande reportagem e o torneio';
 if(route==='edicao3')position=`${names[paper]} · ${paper+1} de 4`;
 if(route==='edicao4')position=`${Math.min(index+1,deck.length)} de ${deck.length} · 4.ª edição`;
 if(route==='momentos')position=`${momentIndex+1} de ${moments.length} · Momentos`;
 const captions=recapTime>=70.04?['Agora, chegámos à 4.ª edição.','O que fiz. O que aprendi. A quem quero agradecer.']:recapTime>=62.04?['Na terceira edição, levei-vos um jornal.','Sugestões para simplificar processos, organizar melhor o trabalho e cuidar das pessoas.']:recapTime>=45.04?['Na segunda edição, partilhei os desafios do dia a dia.','Acompanhamento da equipa, apoio à Rede de Vendas, fechos e Task Forces.']:recapTime>=3?['Foi aqui que começámos.','Desenvolvimento da equipa, integração dos novos colegas e definição de objetivos.']:['Antes de começarmos…','Vamos recordar o que partilhámos este ano.'];
 return <div ref={shell} className="site-shell">
  <header className="site-header"><a className="wordmark" href="#inicio" onClick={()=>go('inicio')}>THE FUTURE IS NOW</a><span className="author">Marco Dias <span>/</span> 2026</span><div className="header-actions"><button className="quiet" aria-expanded={musicOpen} aria-controls="presentation-music" onClick={()=>musicOpen?closeMusic():setMusicOpen(true)}>Música</button><button className="quiet fullscreen" onClick={async()=>{try{document.fullscreenElement?await document.exitFullscreen():await shell.current?.requestFullscreen()}catch{message('Roda o telemóvel para veres a apresentação na horizontal.')}}}>Ecrã inteiro</button></div></header>
  <nav className="edition-tabs" aria-label="Edições">{editions.map(([key,label])=><a key={key} href={'#'+key} onClick={()=>go(key)} className={(route==='abertura'?'inicio':route)===key?'active':''} aria-current={(route==='abertura'?'inicio':route)===key?'page':undefined}>{label}</a>)}</nav>
  <div id="presentation-music"><MusicPlayer ref={musicRef} open={musicOpen} active={musicSession} cue={musicCue} sceneKey={route+'/'+index} onOpen={()=>setMusicOpen(true)} track={musicTrack} onTrackChange={setMusicTrack} suspended={playing||route==='abertura'} playRequest={musicSession?musicRequest:0} continuous={musicSession} onClose={closeMusic}/></div>
  <main className={'view view-'+route} key={route+'-'+index}>
   {route==='inicio'&&<section className="home"><div className="plaque-wrap"><Sign/></div><div className="home-copy"><p className="eyebrow">MARCO DIAS · ZONA NORTE</p><h1>4.ª edição</h1><p className="home-period">Outubro — dezembro de 2026</p><div className="home-actions"><button className="start-button" onClick={()=>startPresentation()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Iniciar apresentação</button><a href="#edicao4" className="text-link" onClick={()=>startPresentation(true)}>Abrir a 4.ª edição</a></div></div><p className="home-note">Antes de começarmos, vamos recordar o que partilhámos este ano.</p></section>}
   {route==='abertura'&&<section className="recap"><div className="heading-row"><div><p className="eyebrow">AS PRIMEIRAS TRÊS EDIÇÕES</p><h1>Vamos recordar.</h1></div><button className="quiet" onClick={()=>go('edicao4')}>Ir para a 4.ª edição</button></div><div className="recap-stage"><video controls playsInline autoPlay preload="metadata" poster="./assets/poster.jpg" aria-label="Recordação das três primeiras edições" {...media} onTimeUpdate={e=>setRecapTime(e.currentTarget.currentTime)} onEnded={()=>{setPlaying(false);go('edicao4')}} src="./assets/abertura.mp4"/></div><div className="recap-caption"><strong>{captions[0]}</strong><span>{captions[1]}</span></div></section>}
   {route==='edicao1'&&<section className="archive"><div className="heading-row"><div><p className="eyebrow">JANEIRO — MARÇO DE 2026</p><h1>1.ª edição <span>O PowerPoint</span></h1></div><a href="./assets/edition1/apresentacao.pdf" className="quiet" target="_blank" rel="noopener">Abrir PDF</a></div><div className="original-slide"><img src={'./assets/edition1/'+ppt.file} alt={ppt.title}/>{index===0&&<video controls playsInline preload="metadata" poster="./assets/edition1/avatar-poster.jpg" aria-label="Avatar de Marco Dias na abertura do PowerPoint" style={{left:archive.avatarBounds.left+'%',top:archive.avatarBounds.top+'%',width:archive.avatarBounds.width+'%',height:archive.avatarBounds.height+'%'}} src="./assets/edition1/avatar.mp4" {...media}/>}</div><div className="archive-index">{archive.slides.map((s,i)=><button key={i} onClick={()=>go('edicao1',i)} className={index===i?'current':''} aria-label={s.title}>{i+1}</button>)}</div></section>}
   {route==='edicao2'&&<section className="archive"><div className="heading-row"><div><p className="eyebrow">ABRIL — JUNHO DE 2026</p><h1>2.ª edição <span>Grande reportagem</span></h1></div></div><div className="edition-video"><video controls playsInline preload="metadata" aria-label="A segunda edição de The Future Is Now" src="./assets/edition2/apresentacao.mp4" {...media}/></div><p className="archive-caption">Acompanhamento da equipa, Rede de Vendas e torneio da Equipa Norte.</p></section>}
   {route==='edicao3'&&<section className="archive newspaper"><div className="heading-row"><div><p className="eyebrow">JULHO — SETEMBRO DE 2026</p><h1>3.ª edição <span>O jornal</span></h1></div><a href="./assets/edition3/jornal.pdf" className="quiet" target="_blank" rel="noopener">Abrir PDF</a></div><a className="paper-page" href={`./assets/edition3/page-0${paper+1}.jpg`} target="_blank" rel="noopener" aria-label={'Ampliar '+names[paper]}><img src={`./assets/edition3/page-0${paper+1}.jpg`} alt={names[paper]+' do jornal The Future Is Now'}/></a><div className="paper-index">{names.map((name,i)=><button key={i} onClick={()=>go('edicao3',i)} className={paper===i?'current':''}>{name}</button>)}</div></section>}
   {route==='edicao4'&&<><nav className="section-tabs" aria-label="Temas da quarta edição">{themes.map(([id,label])=><button key={id} onClick={()=>go('edicao4',deck.findIndex(p=>p.group===id))} className={current.group===id?'active':''}>{label}</button>)}</nav><div className="fourth-stage">
    {current.kind==='cover'&&<section className="fourth-cover"><p className="eyebrow">THE FUTURE IS NOW · MARCO DIAS</p><h1>4.ª edição</h1><p className="period">{data.period}</p><p className="cover-line">O que fiz. O que aprendi.<br/>A quem quero agradecer.</p></section>}
    {current.kind==='question'&&<section className="question-card"><p className="eyebrow">{current.title} · OUTUBRO — DEZEMBRO</p><h1>{current.question}</h1></section>}
    {current.kind==='text'&&<article className={'reading '+(current.photo?'with-photo':'')}>{current.photo&&<aside className="portrait"><div className="portrait-window"><Photo key={current.photo} person={current.photo}/></div></aside>}<div className="reading-copy"><p className="eyebrow">{current.groupTitle||'Uma última palavra'}{current.parts>1?` · ${current.part} de ${current.parts}`:''}</p><h1>{current.title}</h1>{current.subtitle&&<h2>{current.subtitle}</h2>}<div className="paragraphs">{current.paragraphs.map((text:string,i:number)=><p key={i}>{text}</p>)}{current.quote&&<blockquote>{current.quote}</blockquote>}</div></div></article>}
    {current.kind==='quote'&&<section className="closing-quote"><p className="eyebrow">UMA ÚLTIMA PALAVRA…</p><h1>{current.title}</h1>{current.paragraphs.map((text:string,i:number)=><p key={i}>{text}</p>)}</section>}
    {current.kind==='shirt'&&<section className="surprise"><div><p className="eyebrow">PARA O CLÁUDIO</p><h1>{current.title}</h1><p>The Future Is Now · 2026</p></div><Photo person="camisola"/></section>}
    {current.kind==='team'&&<section className="team-finale"><h1>{current.title}</h1><p>THE FUTURE IS NOW | 2026</p><a className="team-moments-link" href="#momentos" onClick={()=>go('momentos')}>Ver fotografias da equipa</a></section>}
   </div></>}
   {route==='momentos'&&<section className="moments"><div className="heading-row"><div><p className="eyebrow">THE FUTURE IS NOW · 2026</p><h1>Momentos com a equipa</h1></div><a className="quiet" href={'./assets/momentos/'+moment.file} target="_blank" rel="noopener">Ampliar fotografia</a></div><p className="moments-intro">Os colegas presentes no The Future Is Now.</p><figure className="moments-photo"><img src={'./assets/momentos/'+moment.file} alt={moment.alt}/></figure><nav className="moments-thumbnails" aria-label="Fotografias dos colegas">{moments.map((photo,i)=><button type="button" key={photo.file} className={momentIndex===i?'current':''} aria-label={'Ver fotografia '+(i+1)+': '+photo.alt} aria-pressed={momentIndex===i} onClick={()=>go('momentos',i)}><img src={'./assets/momentos/'+photo.file} alt="" loading="lazy"/></button>)}</nav></section>}
  </main>
  <footer className="site-footer"><button className="step" onClick={()=>step(-1)} disabled={route==='inicio'}>Voltar</button><span className="position">{position}</span><button className="step" onClick={()=>step(1)}>{(route==='edicao4'&&index>=deck.length-1)||(route==='momentos'&&index>=moments.length-1)?'Voltar ao início':'Avançar'}</button></footer>
  {notice&&<div className="toast" role="status">{notice}</div>}
 </div>;
}
