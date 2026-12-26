---
layout: home

hero:
  name: '@moeru/three-mmd'
  text: Use MMD on Three.js
  tagline: Load PMX and PMD models, play VMD animations and VPD poses, render WebGL or WebGPU toon materials, and plug in physics.
  actions:
    - theme: brand
      text: Getting started
      link: /getting-started
    - theme: alt
      text: Physics
      link: /physics
    - theme: alt
      text: GitHub
      link: https://github.com/moeru-ai/three-mmd

features:
  - title: Standard Three.js objects
    details: MMDLoader returns a SkinnedMesh, VMD motions compile to standard AnimationClips for AnimationMixer, and PMX edges feed OutlineEffect directly.
  - title: Full PMX runtime
    details: Evaluates IK, rotation and translation grants, fixed-axis bones, SDEF skinning, and vertex, bone, material, UV, and group morphs.
  - title: WebGL and WebGPU toon materials
    details: Ships MMDToonMaterial for WebGLRenderer and MMDToonNodeMaterial (TSL) for WebGPURenderer with matching parameters.
  - title: Pluggable physics
    details: Choose main-thread or Web Worker Ammo.js rigid-body physics, lightweight SpringBone physics, or implement PhysicsService yourself.
---
