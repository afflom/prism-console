import {chromium} from 'playwright';
if(process.env.CHROMIUM){
  const launch=chromium.launch.bind(chromium);
  chromium.launch=options=>launch({...options,executablePath:process.env.CHROMIUM});
}
