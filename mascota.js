// Pudi: un pudú que atiende el puesto. pet(pose) devuelve su dibujo en SVG.
// Poses: hola (saluda), feliz (celebra), guia (señala), dormida, atenta (avisa algo).
const pet=(()=>{
  // Colores: K línea, P pelaje, L hocico y panza, S mejillas, N nariz, C cuernitos, V delantal, Y gorro.
  // Si cambias P, V o Y, vuelve a exportar los íconos.
  const K='#251a3a',P='#c9804f',D='#a9643a',L='#fbe6cf',S='#f58f8f',N='#3a2436',C='#f3dcb4',V='#7a4fc0',Y='#ffc628';
  const st=`stroke="${K}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  // oreja y cuernito del lado izquierdo; los del derecho son su reflejo
  const ear=`<g ${st}><path d="M62 44C56 32 54 20 59 13c7 3 13 14 15 27z" fill="${C}"/><path d="M54 66C34 66 14 56 10 42c-2-9 6-13 16-11 16 3 30 13 38 24z" fill="${P}"/></g><path d="M48 57C36 55 25 49 20 41c10-1 22 5 31 13z" fill="${S}"/>`;
  const hat=`<g ${st}><path d="M70 40c2-20 14-29 30-29s28 9 30 29z" fill="${Y}"/><path d="M88 13c-3 8-4 17-4 27h32c0-10-1-19-4-27-7-3-17-3-24 0z" fill="#fff"/><path d="M62 39h19v5a9.5 9.5 0 0 1-19 0zM100 39h19v5a9.5 9.5 0 0 1-19 0z" fill="${Y}"/><path d="M81 39h19v5a9.5 9.5 0 0 1-19 0zM119 39h19v5a9.5 9.5 0 0 1-19 0z" fill="#fff"/></g>`;
  const eyes={
    open:`<g fill="${L}"><ellipse cx="66" cy="84" rx="13" ry="14"/><ellipse cx="134" cy="84" rx="13" ry="14"/></g><g class="blink" fill="${K}"><ellipse cx="68" cy="86" rx="8" ry="10"/><ellipse cx="132" cy="86" rx="8" ry="10"/><circle cx="71" cy="82" r="3" fill="#fff"/><circle cx="135" cy="82" r="3" fill="#fff"/><circle cx="65.5" cy="90" r="1.6" fill="#fff"/><circle cx="129.5" cy="90" r="1.6" fill="#fff"/></g>`,
    happy:`<g ${st} fill="none"><path d="M58 89q10-13 20 0M122 89q10-13 20 0"/></g>`,
    sleep:`<g ${st} fill="none"><path d="M58 85q10 9 20 0M122 85q10 9 20 0"/></g>`};
  const mouth={
    smile:`<path d="M91 110q4.5 6 9 0 4.5 6 9 0" fill="none" ${st} stroke-width="4"/>`,
    big:`<path d="M90 109h20c0 8-4 12-10 12s-10-4-10-12z" fill="#c22a55" ${st}/>`,
    o:`<ellipse cx="100" cy="113" rx="4" ry="4.5" fill="#c22a55" ${st} stroke-width="4"/>`};
  // Patas delanteras: d = trazo desde el hombro, z = pezuña en la punta.
  const paw=(d,z)=>`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${K}" stroke-width="24"/><path d="${d}" stroke="${P}" stroke-width="14"/><path d="${z}" stroke="${N}" stroke-width="14"/></g>`;
  const flip=x=>`<g transform="matrix(-1 0 0 1 200 0)">${x}</g>`, down=paw('M76 142Q59 150 58 165','M58 166v2')+`<circle cx="83" cy="142" r="13" fill="${P}"/>`, high=paw('M78 144Q56 152 41 138','M41 138l-2-3')+`<circle cx="85" cy="142" r="13" fill="${P}"/>`;
  // dl y dr descansan; ul y ur están levantadas; pr sostiene el lápiz
  const arm={dl:down,dr:flip(down),ul:high,ur:flip(high),
    pr:`<g ${st}><path d="M150 143l22-31 10 7-22 31-12 5z" fill="${Y}"/><path d="M172 112l5-7c3-4 13 3 10 7l-5 7z" fill="${S}"/></g>${paw('M122 144Q142 156 157 140','M157 140l2-2')}<circle cx="115" cy="142" r="13" fill="${P}"/>`};
  const poses={hola:['open','big','dl','ur'],feliz:['happy','big','ul','ur'],guia:['open','smile','dl','pr'],dormida:['sleep','o','dl','dr'],atenta:['open','o','ul','dr']};
  const extra={feliz:`<g fill="${Y}" ${st} stroke-width="3"><path d="M18 158l4 8 9 1-6.5 6 1.5 9-8-4-8 4 1.5-9-6.5-6 9-1z"/><path d="M180 154l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/></g>`,
    dormida:`<g transform="translate(10 -14)" fill="none" ${st} style="stroke:#a98be0"><path d="M160 30h11l-11 12h11M180 9h8l-8 9h8"/></g>`};
  const head=(e,m)=>`${ear}<g transform="matrix(-1 0 0 1 200 0)">${ear}</g><path d="M100 33c38 0 60 22 60 52 0 28-24 44-60 44s-60-16-60-44c0-30 22-52 60-52z" fill="${P}" ${st}/><path d="M100 92c18 0 29 8 29 19 0 10-12 15.5-29 15.5S71 121 71 111c0-11 11-19 29-19z" fill="${L}"/><g fill="${L}"><circle cx="88" cy="62" r="3.5"/><circle cx="112" cy="62" r="3.5"/><circle cx="100" cy="70" r="3"/></g><g fill="${S}"><ellipse cx="54" cy="106" rx="9" ry="6"/><ellipse cx="146" cy="106" rx="9" ry="6"/></g>${eyes[e]}<path d="M88 97c0-5 5-7 12-7s12 2 12 7c0 6-6 10-12 10s-12-4-12-10z" fill="${N}"/><ellipse cx="96" cy="95" rx="3.5" ry="2" fill="#fff" opacity=".7"/>${mouth[m]}${hat}`;
  return (pose='hola',onlyHead)=>{const[e,m,l,r]=poses[pose];
    return `<svg class="pet" viewBox="${onlyHead?'0 4 200 132':'0 0 200 200'}" aria-hidden="true">${onlyHead?'':`<path d="M128 166c6-12 18-14 22-7 4 8-6 17-20 17z" fill="${L}" ${st}/><g fill="${D}" ${st}><path d="M70 178h24v14a4 4 0 0 1-4 4H74a4 4 0 0 1-4-4zM106 178h24v14a4 4 0 0 1-4 4h-16a4 4 0 0 1-4-4z"/></g><path d="M70 187h24v5a4 4 0 0 1-4 4H74a4 4 0 0 1-4-4zM106 187h24v5a4 4 0 0 1-4 4h-16a4 4 0 0 1-4-4z" fill="${N}" ${st}/><path d="M100 118c22 0 34 18 34 40s-12 32-34 32-34-10-34-32 12-40 34-40z" fill="${P}" ${st}/>${arm[l]}${arm[r]}<path d="M76 146h48c5 6 8 12 8 20 0 14-12 21-32 21s-32-7-32-21c0-8 3-14 8-20z" fill="${V}" ${st}/><path d="M88 160h24v9a12 9 0 0 1-24 0z" fill="#fff" ${st} stroke-width="4"/>`}${head(e,m)}${onlyHead?'':extra[pose]||''}</svg>`};
})();
