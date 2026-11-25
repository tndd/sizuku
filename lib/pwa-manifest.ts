import type {MetadataRoute} from 'next';
import {themeBackground} from './browser-theme';
export default function manifest():MetadataRoute.Manifest {
 // The splash background is the maskable icon's own white (#ffffff), not the
 // app's --bg: the OS draws the white-baked maskable plate on this field, and
 // a near-white field (#f8faf7) makes the plate's edge read as a white frame.
 return {id:'/',name:'しずく',short_name:'しずく',description:'日々の体調を、ひとことずつ。',lang:'ja',start_url:'/',scope:'/',display:'standalone',background_color:'#ffffff',theme_color:themeBackground.dark,icons:[
  {src:'/icons/icon-192-v15.png',sizes:'192x192',type:'image/png',purpose:'any'},
  {src:'/icons/icon-512-v15.png',sizes:'512x512',type:'image/png',purpose:'any'},
  {src:'/icons/icon-1024-v15.png',sizes:'1024x1024',type:'image/png',purpose:'any'},
  {src:'/icons/maskable-512-v15.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
 ]};
}
