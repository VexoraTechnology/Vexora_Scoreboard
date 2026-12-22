// Web app manifest so the site can be added to a phone's home screen.
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Vexora Esport', short_name: 'Vexora', description: 'Live esports tournament scores and leaderboards.', start_url: '/', display: 'standalone', background_color: '#04050b', theme_color: '#04050b', icons: [{ src: '/logo.png', sizes: '512x512', type: 'image/png' }] };
}
