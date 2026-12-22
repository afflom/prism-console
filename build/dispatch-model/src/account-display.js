function syncQuickControls(){
 const display=config.display.account;
 const values={dnd:state.dnd,streams:!state.muteStreams&&state.channels.streams,updates:state.channels.updates,assistants:state.channels.assistants};
 for(const [key,id,button,label] of display.switches){
  const value=values[key],control=el(id),text=value?display.on:display.off;
  if(control){control.setAttribute('aria-checked',String(value));control.textContent=text;}
  txt(button,label+': '+text);
 }
 for(const [key,prefixes,options] of display.choices){
  for(const prefix of prefixes)for(const option of options)el(prefix+option)?.setAttribute('aria-pressed',String(state[key]===option));
 }
 for(const [key,id,expected] of display.toggles)el(id)?.setAttribute('aria-pressed',String(state[key]===expected));
 const scale=el(display.fontScale);
 if(scale)scale.value=state.fontScale;
}
