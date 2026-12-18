<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { hpLevel, hpPercent } from '../../utils/hpBar'

const props = defineProps<{ current: number; max: number; temp?: number }>()

const percent = computed(() => hpPercent(props.current, props.max))
const tempPercent = computed(() => hpPercent(props.temp ?? 0, props.max))
const level = computed(() => hpLevel(props.current, props.max))
const statusLabel = computed(() => ({ healthy: 'NOMINAL', wounded: 'DAMAGED', critical: 'CRITICAL' })[level.value])
const hasTemp = computed(() => (props.temp ?? 0) > 0)

// Honour prefers-reduced-motion in JS too, so no transient effect classes are applied.
const reducedMotion = ref(false)
let mql: MediaQueryList | null = null
function syncMotion() { reducedMotion.value = !!mql?.matches }
onMounted(() => {
  mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  syncMotion()
  mql?.addEventListener?.('change', syncMotion)
})
onUnmounted(() => mql?.removeEventListener?.('change', syncMotion))

// Brief one-shot effect on change: 'damage' glitches, 'heal' pulses.
const effect = ref<'damage' | 'heal' | ''>('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.current, (now, before) => {
  if (reducedMotion.value || now === before) return
  effect.value = ''
  clearTimeout(timer)
  // Re-apply on the next frame so the animation restarts for back-to-back changes.
  requestAnimationFrame(() => {
    effect.value = now < before ? 'damage' : 'heal'
    timer = setTimeout(() => { effect.value = '' }, 900)
  })
})
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <div
    class="vitals"
    :class="[`vitals--${level}`, effect && `vitals--${effect}`, { 'vitals--reduced': reducedMotion }]"
    role="meter"
    aria-label="Hit points"
    :aria-valuenow="current"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuetext="`${current} of ${max} hit points${hasTemp ? `, plus ${temp} temporary` : ''}`"
  >
    <div class="vitals__frame">
      <div class="vitals__track">
        <div class="vitals__chunk" :style="{ width: `${percent}%` }"></div>
        <div class="vitals__fill" :style="{ width: `${percent}%` }"></div>
        <div class="vitals__segments"></div>
        <div class="vitals__scan"></div>
      </div>
      <div v-if="hasTemp" class="vitals__temp" data-testid="vitals-temp" :style="{ width: `${tempPercent}%` }"></div>
    </div>
    <div class="vitals__readout">
      <span class="vitals__status" data-testid="vitals-status">{{ statusLabel }}</span>
      <span class="vitals__value">{{ current }}<span class="vitals__sep"> / </span>{{ max }}<span class="vitals__unit"> HP</span></span>
      <span v-if="hasTemp" class="hp-temp">+{{ temp }} temp</span>
    </div>
  </div>
</template>

<style scoped>
.vitals {
  --hp-color: var(--color-accent);
  --hp-bright: var(--color-accent-bright);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.vitals--wounded { --hp-color: var(--color-warning); --hp-bright: var(--color-warning); }
.vitals--critical { --hp-color: var(--color-danger); --hp-bright: var(--color-danger); }

.vitals__frame {
  position: relative;
  flex: 1 1 14rem;
  min-width: 6rem;
  padding-top: 4px;
}
/* Angular HUD framing: clipped corners on the track */
.vitals__track {
  position: relative;
  height: 1.125rem;
  background: var(--color-bg-surface);
  border: 1px solid color-mix(in srgb, var(--hp-color) 45%, var(--color-border));
  clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px));
  box-shadow: inset 0 0 6px color-mix(in srgb, var(--hp-color) 25%, transparent);
  overflow: hidden;
}
.vitals__fill, .vitals__chunk {
  position: absolute;
  inset: 0 auto 0 0;
}
.vitals__fill {
  background: linear-gradient(90deg, var(--hp-color), var(--hp-bright));
  box-shadow: 0 0 10px var(--hp-color);
  transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1), background 0.4s ease;
}
/* Trailing damage chunk: lags behind the fill so a hit visibly drains away */
.vitals__chunk {
  background: repeating-linear-gradient(45deg, var(--color-text) 0 3px, var(--hp-color) 3px 6px);
  opacity: 0.55;
  transition: width 0.9s ease-out 0.45s;
}
/* Digital segmentation: gaps cut through the fill every ~10px */
.vitals__segments {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(90deg, transparent 0 8px, var(--color-bg) 8px 10px);
  pointer-events: none;
}
.vitals__scan {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0 1px, transparent 1px 3px);
  pointer-events: none;
}
.vitals__temp {
  position: absolute;
  top: 0;
  left: 0;
  max-width: 100%;
  height: 3px;
  background: var(--color-secondary-bright);
  box-shadow: 0 0 6px var(--color-secondary);
  transition: width 0.5s ease;
}

.vitals__readout {
  display: flex;
  justify-content: flex-start;
  min-width: 13.5rem;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}
.vitals__value {
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--hp-bright);
  text-shadow: 0 0 8px color-mix(in srgb, var(--hp-color) 60%, transparent);
  white-space: nowrap;
}
/* Status word gives a non-colour cue, since a theme's warning and danger hues can be close */
.vitals__status {
  font-size: 0.5625rem;
  letter-spacing: 0.14em;
  color: var(--hp-color);
  border-left: 2px solid var(--hp-color);
  padding-left: 0.4rem;
  opacity: 0.85;
}
.vitals--critical .vitals__status { font-weight: 700; opacity: 1; }
.vitals__sep { opacity: 0.5; white-space: pre; }
.vitals__unit { font-size: 0.6875rem; opacity: 0.7; letter-spacing: 0.1em; }
.hp-temp {
  font-size: 0.6875rem;
  color: var(--color-secondary-bright);
  background: var(--color-secondary-subtle);
  border: 1px solid color-mix(in srgb, var(--color-secondary) 50%, transparent);
  padding: 0.0625rem 0.4rem;
  white-space: nowrap;
  clip-path: polygon(0 0, calc(100% - 5px) 0, 100% 5px, 100% 100%, 0 100%);
}

/* Change effects (one-shot, ~0.9s) */
.vitals--damage .vitals__track { animation: hp-glitch 0.5s steps(2, end); }
.vitals--damage .vitals__value { animation: hp-flicker 0.6s steps(1, end); }
.vitals--heal .vitals__fill { animation: hp-heal 0.9s ease-out; }
.vitals--heal .vitals__value { text-shadow: 0 0 12px var(--color-success); }

@keyframes hp-glitch {
  0% { transform: translateX(0); filter: none; }
  20% { transform: translateX(-3px); filter: hue-rotate(40deg) brightness(1.6); }
  40% { transform: translateX(3px); filter: brightness(0.8); }
  60% { transform: translateX(-1px); filter: brightness(1.4); }
  100% { transform: translateX(0); filter: none; }
}
@keyframes hp-flicker {
  0%, 40%, 80% { opacity: 0.35; }
  20%, 60%, 100% { opacity: 1; }
}
@keyframes hp-heal {
  0% { filter: brightness(2.2) saturate(1.4); box-shadow: 0 0 22px var(--color-success); }
  100% { filter: none; }
}

/* Critical: slow, subtle warning pulse */
.vitals--critical .vitals__track { animation: hp-warn 1.8s ease-in-out infinite; }
.vitals--critical.vitals--damage .vitals__track { animation: hp-glitch 0.5s steps(2, end), hp-warn 1.8s ease-in-out infinite; }
@keyframes hp-warn {
  0%, 100% { box-shadow: inset 0 0 6px color-mix(in srgb, var(--hp-color) 25%, transparent); }
  50% { box-shadow: inset 0 0 12px color-mix(in srgb, var(--hp-color) 70%, transparent), 0 0 8px var(--hp-color); }
}

@media (prefers-reduced-motion: reduce) {
  .vitals *, .vitals { animation: none !important; transition: none !important; }
}
.vitals--reduced *, .vitals--reduced { animation: none !important; transition: none !important; }

@media (max-width: 640px) {
  .vitals { flex-direction: column; align-items: stretch; gap: 0.25rem; width: 100%; }
  .vitals__frame { flex: 0 0 auto; min-width: 0; }
  .vitals__readout { min-width: 0; justify-content: flex-end; }
  .vitals__status { margin-right: auto; }
}
</style>
