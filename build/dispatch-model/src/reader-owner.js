reader(){
 const ticket=openBrowserUri.active;
 if(!ticket)return false;
 const {browser,reader,collection}=browse,now=browseSigner(),key=state.custody?.[collection.credential]||state.custody;
 const sameKey=ticket.key===key,previous=ticket.signer;
 if(sameKey&&sameRecord(previous,now))return false;
 if(!ticket.pending&&sameKey&&!previous.locked&&!now.locked&&
   (!previous.subject||previous.subject===now.subject)&&(!ticket.private||!now.unissued)){
  ticket.signer=now;
  return false;
 }
 openBrowserUri.active=null;
 Object.assign(state.browser,{uri:'',doc:null,tab:config.display.reader.tabs[reader.tabs.start],history:[],cursor:-1,appStage:null});
 if(el(browser.url))el(browser.url).value='';
 txt(browser.pill,'');txt(browser.proof,'');
 renderBrowserSurface();
 return true;
}
