import routes from './routes.js';

const savedAccent = localStorage.getItem('accent') || '#0066ff';

export const store = Vue.reactive({
    dark: JSON.parse(localStorage.getItem('dark')) || false,

    accent: savedAccent,

    toggleDark() {
        this.dark = !this.dark;
        localStorage.setItem('dark', JSON.stringify(this.dark));
    },

    setAccent(color) {
        this.accent = color;
        localStorage.setItem('accent', color);
        applyAccent(color);
    },
});

applyAccent(savedAccent);

function applyAccent(color) {
    const hex = color.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;

    const linearize = (value) =>
        value <= 0.04045
            ? value / 12.92
            : Math.pow((value + 0.055) / 1.055, 2.4);

    const luminance =
        0.2126 * linearize(r) +
        0.7152 * linearize(g) +
        0.0722 * linearize(b);

    const foreground = luminance > 0.179 ? '#171717' : '#ffffff';
    document.documentElement.dataset.accentContrast =
    luminance > 0.179 ? 'dark' : 'light';

    document.documentElement.style.setProperty('--color-accent', color);
    document.documentElement.style.setProperty('--color-on-primary', foreground);
}

const app = Vue.createApp({
    data: () => ({ store }),
});
const router = VueRouter.createRouter({
    history: VueRouter.createWebHashHistory(),
    routes,
});

app.use(router);
app.mount('#app');
