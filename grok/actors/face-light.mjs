// Keep the painted features readable under a backlight. Steer the studio key
// toward the scene's directional lights, in proportion to their luminance.
export const portraitLighting = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
    struct DirectionalLight { vec3 direction; vec3 color; };
    uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
  #endif
  void portraitLight(out vec3 key, out vec3 tint) {
    key=normalize(vec3(-.47,.74,.49));
    tint=vec3(1.);
    #if NUM_DIR_LIGHTS > 0
      vec3 direction=vec3(0.), radiance=vec3(0.);
      float energy=0.;
      for(int i=0;i<NUM_DIR_LIGHTS;i++){
        vec3 rgb=directionalLights[i].color;
        float strength=dot(rgb,vec3(.2126,.7152,.0722));
        direction+=directionalLights[i].direction*strength;
        radiance+=rgb;
        energy+=strength;
      }
      if(energy>.001){
        key=normalize(key+.45*(vec4(direction/energy,0.)*viewMatrix).xyz);
        tint=mix(tint,clamp(radiance/energy,.58,1.42),.22);
      }
    #endif
  }`
