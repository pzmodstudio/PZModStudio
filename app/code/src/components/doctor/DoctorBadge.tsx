const portrait = [
  '       ddddddd      ',
  '     ddwwwwwwddd    ',
  '    dwwwwwwwwaaad   ',
  '   dwwaaawwwwaaad   ',
  '   dwaaaaaffffaaad  ',
  '   daadfffffffaad   ',
  '   dadfffffffffdd   ',
  '   daddddddfdddddd  ',
  '   fadwbbbdxdbbbwd  ',
  '   fxdblbbdddblbbd  ',
  '    xaddddfxfdddd   ',
  '     aafffffffxa    ',
  '     aawwwwwwwaa    ',
  '     daaadxxdaaa    ',
  '      dawwwwwaa     ',
  '     wwdxaaaaxww    ',
  '   wwwwtdxxxdttwww  ',
  '  wwwdawtttttwwdwww ',
  '  wwadwwattttawwdaw ',
  ' awwadwwattttawwdaa ',
  ' awwwddwattttawbbaa ',
  ' awwwwwwattttawbwaa ',
];
const palette: Record<string,string> = {d:'#142638', w:'#f4f5dc', a:'#95b8bc', f:'#ffce94', x:'#cc845e', t:'#24b9a5', b:'#265477', l:'#77ede3'};
export function DoctorBadge() {
  return <svg className="doc-badge" viewBox="0 0 20 22" shapeRendering="crispEdges" aria-hidden="true">
    {Object.entries(palette).map(([key,fill]) => <path key={key} fill={fill} d={portrait.map((row,y) => [...row].map((v,x) => v === key ? 'M'+x+' '+y+'h1v1h-1z' : '').join('')).join('')}/>)}
    <path className="doc-lids" opacity="0" fill="#142638" d="M6 8h4v2H6zM13 8h4v2h-4z"/>
  </svg>;
}
