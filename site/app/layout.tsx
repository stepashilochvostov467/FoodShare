import 'leaflet/dist/leaflet.css';
import './globals.css';
import './cabinet.css';
import './reference-design.css';
import './venue-map.css';

export const metadata={title:'FoodShare — еда со смыслом',description:'Спасайте вкусную еду в Кирове'};
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="ru"><body>{children}</body></html>}



