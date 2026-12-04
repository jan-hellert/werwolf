import { mount } from 'svelte';
import App from './App.svelte';
import { simulateGesture } from './camera/camera.svelte';

if (location.hash === '#e2e') (window as unknown as { wwGesture: typeof simulateGesture }).wwGesture = simulateGesture;

const app = mount(App, { target: document.getElementById('app')! });

export default app;
