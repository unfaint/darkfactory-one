## The idea in one sentence

If part of a job **cannot** be split across workers, that part sets a hard ceiling on how much faster the whole job can get, no matter how much hardware you add.

## The formula

Say a program takes 1 unit of time on one core, and a fraction **p** of that time can be spread perfectly across **n** cores. The remaining **1 − p** is serial: start-up, a lock everyone waits on, merging results, writing one output file.

$$
S(n) = \frac{1}{(1 - p) + \dfrac{p}{n}}
$$

As $n$ grows, $p/n$ shrinks toward zero, but $1 - p$ stays the same. So the speedup approaches a ceiling:

$$
S(\infty) = \frac{1}{1 - p}
$$

With **p = 95%** the ceiling is **20×**. With 1,000 cores you get about 19.6×. With a million cores you still get under 20×.

## What to try above

- **Drag the numbers in the formula**, or use the sliders: both move the same values. **Set p to 0.95 and drag n.** The curve rises quickly and then goes flat. Past roughly 256 cores, extra hardware buys almost nothing.
- **Watch "Efficiency per core".** At 64 cores and p = 95%, each core does about a quarter of the useful work it could. The rest of the time it waits for the serial part.
- **Now move p instead.** Going from 95% to 99% raises the ceiling from 20× to 100×. Shrinking the serial part is usually worth more than adding cores.
- **Look at "Where the time goes".** The red hatched serial segment never shrinks. On many cores it dominates the bar.

## Why it matters in practice

- **Locks and shared state.** A single mutex around a hot data structure is a serial fraction. Under load, threads queue up behind it and adding threads stops helping.
- **Coordinators and leaders.** A single scheduler, a single database primary or a single Kafka partition behaves like the $1 - p$ term for the system around it.
- **CI pipelines.** Splitting tests across 50 machines does not help if checkout, dependency install and the final report take most of the time.
- **Data pipelines.** "Map" stages scale out; the final "reduce" or write to one place often does not.

## The optimistic counterpoint: Gustafson's law

Amdahl assumes the **problem size is fixed**. In practice, people often use more hardware to solve **bigger** problems: higher resolution, more data, more users. If the parallel part grows with $n$ while the serial part stays the same, the *scaled* speedup is:

$$
S_{\text{scaled}}(n) = (1 - p) + p \cdot n
$$

Tick "Compare with Gustafson's law" to see the difference. Neither law is wrong: they answer different questions. Amdahl asks "how much faster does *this* job get?". Gustafson asks "how much more work can I do in the same time?".

## Limits of the model

Real systems are usually **worse** than Amdahl's curve. Coordination costs grow with the number of workers (cache-coherence traffic, network chatter, lock contention), so at some point adding workers makes things slower. The Universal Scalability Law adds a term for that effect. Amdahl's law is the best case, not the forecast.
