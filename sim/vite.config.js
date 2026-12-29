import {simulatorPolicy} from "./headers.mjs";
import {readFileSync} from 'node:fs';

const rapier = '@dimforge/rapier3d-compat';
const filename = 'vendor/rapier-0.21.0.mjs';
const sharedPhysics = {
  external: [rapier],
  output: {paths: {[rapier]: '/sim/' + filename}},
};

export default {
  base: '/sim/',
  preview: {headers: {'Content-Security-Policy': simulatorPolicy}},
  define: {__ROBOLAB_BUILD__: JSON.stringify('15.10.22-r74')},
  plugins: [{
    name: 'shared-physics-module',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: filename, source: readFileSync(new URL(import.meta.resolve(rapier)))});
    },
  }],
  worker: {format: 'es', rollupOptions: sharedPhysics},
  build: {
    // Preserve the simulator's browser targets from Vite 5.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    rollupOptions: {
      ...sharedPhysics,
      input: ['index.html', 'verification.html', 'research.html', 'showroom.html', 'motion.html', 'test-lab.html'],
    },
  },
};
