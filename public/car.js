// Carro desenhado para a app. Cada data-part é o id da peça em calc.js.
const spokes=[0,72,144,216,288].map(a=>`<path d="M-4.5 -7L-6.5 -28H6.5L4.5 -7Z" transform="rotate(${a})"/>`).join("");
const wheel=x=>`<g transform="translate(${x} 190)"><circle class="tyre" data-part="pneus" r="43"/><circle class="disc" data-part="freios" r="24"/><path class="caliper" data-part="freios" d="M14 -22A26 26 0 0 1 26 2L17 1A17 17 0 0 0 9 -14Z"/><g class="rim" data-part="rodas"><circle r="30" fill="none" stroke-width="5"/><g class="sp">${spokes}</g><circle class="sp" r="8"/></g></g>`;
let uid=0;
export const car=(n=++uid)=>`<svg class="car" viewBox="0 40 900 210" aria-hidden="true" focusable="false">
<defs><linearGradient id="beam${n}"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="glow${n}"><stop stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="440" cy="234" rx="400" ry="7" fill="#000" opacity=".45"/>
<ellipse class="fx" data-fx="neon" cx="440" cy="230" rx="330" ry="17" fill="url(#glow${n})"/>
<g class="body">
<path class="fx" data-fx="xenon" d="M806 150L900 128V212L808 163Z" fill="url(#beam${n})"/>
<path class="fx" data-fx="nitro" d="M62 203C40 196 26 206 4 200C20 208 14 212 2 217C26 215 42 220 62 213Z" fill="#fff"/>
<path class="p" data-part="escape" d="M58 202H104V214H58Z"/>
<path class="shell" d="M84 116L228 106L322 66C356 50 440 49 478 60L574 106C650 110 730 122 776 138L804 148C824 158 826 176 822 192L812 210H706A51 51 0 0 0 604 210H256A51 51 0 0 0 154 210H84C70 196 66 168 72 146Z"/>
<path class="p" data-part="aero" d="M62 74L70 72L74 82L168 80L170 89L150 90L156 111L146 112L139 91L104 92L112 114L102 115L94 93L68 95Z"/>
<path class="p" data-part="teto" d="M322 67C356 51 440 50 478 61L484 70C440 60 360 61 332 74Z"/>
<path class="p glass" data-part="vidro" d="M240 107L330 75C350 68 372 66 392 65.500L396 107ZM404 107L400 65.500C430 65 460 67 482 71L560 107Z"/>
<path class="p" data-part="capo" d="M572 107C650 111 728 123 774 138L758 145C704 130 640 121 578 118Z"/>
<path class="p" data-part="turbo" d="M636 109L648 99C672 99 694 103 712 109L700 119C680 115 658 112 636 109Z"/>
<path class="p" data-part="pintura" d="M88 118L262 109V190H256A51 51 0 0 0 154 190H128L110 148H80Z"/>
<path class="p" data-part="pintura" d="M268 111H558C570 112 574 115 574 121V190H268Z"/>
<path class="p" data-part="plama" d="M580 121C640 125 704 133 756 147L742 190H706A51 51 0 0 0 604 190H580Z"/>
<path class="decal" data-part="decal" d="M120 158L262 148V158L126 170ZM268 147.500L574 126V136L268 157.500ZM580 125.500L664 121L700 128L580 135.500Z"/>
<path class="handle" d="M286 128H316V133H286Z"/>
<path class="p" data-part="ptras" d="M76 151H107L125 193H154L151 210H86C74 198 70 174 76 151Z"/>
<path class="p" data-part="placa" d="M66 160H76V182H66Z"/>
<path class="p" data-part="saias" d="M257 194H603L606 210H254Z"/>
<path class="p" data-part="pdiant" d="M760 149L788 158H820C824 170 823 182 820 192L811 210H709L706 193H746Z"/>
<path class="p" data-part="xenon" d="M764 142L800 149C808 152 813 155 816 158L789 157L762 148Z"/>
<path class="p" data-part="grelha" d="M788 170H821L818 190H780Z"/>
<path class="p" data-part="chassi" d="M160 212H700V218H160Z"/>
<path class="armor" d="M84 116L228 106L322 66C356 50 440 49 478 60L574 106C650 110 730 122 776 138L804 148C824 158 826 176 822 192L812 210H706A51 51 0 0 0 604 210H256A51 51 0 0 0 154 210H84C70 196 66 168 72 146Z"/>
</g>${wheel(205)}${wheel(655)}</svg>`;
// sel = escolhas, on = tem nitro
export function paint(root,sel,nitro){
  root.querySelectorAll("[data-part]").forEach(e=>e.classList.toggle("on",!!sel[e.dataset.part]));
  root.querySelectorAll("[data-fx]").forEach(e=>e.classList.toggle("on",e.dataset.fx==="nitro"?!!nitro:!!sel[e.dataset.fx]));
  const c=root.querySelector(".car");
  c.style.setProperty("--drop",(sel.ar?9:(sel.susp||0)*1.8)+"px"); // a suspensão baixa o carro
  c.style.setProperty("--armor",(sel.carro||0)*1.3);
}
