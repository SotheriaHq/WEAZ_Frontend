import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,useLocation,useNavigate} from 'react-router-dom';
import {IslandBottomNav,type IslandBottomNavItem} from '../../src/components/navigation/IslandBottomNav';
import '../../src/index.css';

function Fixture(){
 const [expanded,setExpanded]=useState(false);
 const location=useLocation(),navigate=useNavigate();
 const keys=expanded?['Runway','Bag','Market','Messages','Profile']:['Runway','Market','Messages','Profile'];
 const items:IslandBottomNavItem[]=keys.map(label=>({key:label,path:'/'+label.toLowerCase(),label,active:location.pathname==='/'+label.toLowerCase(),
  emoji:<span aria-hidden="true">●</span>,badge:label==='Messages'?12:label==='Bag'?2:undefined,badgeKind:label==='Bag'?'items':'unread'}));
 return <main style={{minHeight:1500}}>
  <button onClick={()=>setExpanded(value=>!value)}>Change account navigation</button>
  <p>Current route: {location.pathname}</p>
  <IslandBottomNav items={items} onSelect={item=>navigate(item.path)}/>
 </main>;
}
createRoot(document.getElementById('root')!).render(<MemoryRouter initialEntries={['/market']}><Fixture/></MemoryRouter>);
