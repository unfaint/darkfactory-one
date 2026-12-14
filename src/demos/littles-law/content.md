## Two ideas that explain most latency problems

1. **Little's law** links three numbers in any stable system: how many requests are inside it, how fast they arrive and how long each one stays.
2. **Queueing delay is non-linear.** As a server gets busier, waiting time does not grow steadily; it shoots up as utilisation approaches 100%. On a chart it looks like a hockey stick.

## Little's law

$$
L = \lambda \cdot W
$$

- **L**: average number of requests in the system (being served or waiting)
- **λ** (lambda): average arrival rate, for example requests per second
- **W**: average time a request spends in the system

It holds for almost any stable system: a web server, a thread pool, a checkout line, a Kafka consumer group. It doesn't care about the arrival pattern or the order requests are served in. That makes it a handy sanity check:

- Your service handles **2,000 req/s** with **50 ms** average latency. Then about **100 requests** are in flight at any moment. A connection pool of 64 will be a bottleneck.
- A queue holds **12,000 messages** and consumers drain **400 msg/s**. A new message will wait roughly **30 seconds**.

The simulation panel above checks the law on live data: the measured **L** and **λ·W** come out equal.

## The hockey stick

The simplest queueing model, **M/M/1**, assumes random (Poisson) arrivals, random (exponential) service times and one server. Its mean time in system is:

$$
W = \frac{S}{1 - \rho}
$$

where **S** is the average service time and **ρ** (rho) is utilisation, the fraction of time the server is busy.

| Utilisation | Mean latency |
|---|---|
| 50% | 2 × S |
| 80% | 5 × S |
| 90% | 10 × S |
| 95% | 20 × S |
| 99% | 100 × S |

## What to try above

- **Drag utilisation from 50% to 90%.** The mean latency grows 5×, not 1.8×. The server isn't any slower; requests just wait in line.
- **Look at p99.** In M/M/1, p99 latency is about **4.6× the mean**. Users notice p99, and so do services that fan out to many backends.
- **Set utilisation to 95% and press "New random run" a few times.** The number in system swings wildly. High utilisation isn't only slow on average, it is unpredictable.
- **Change the service time.** The shape of the curve stays the same; only the scale changes. Making each request faster helps twice: shorter service *and* lower utilisation.

## Why it matters in practice

- **Capacity planning.** "We're only at 85% CPU" can already mean latency 6–7× the unloaded value. Many teams target 50–70% for latency-sensitive services.
- **Autoscaling thresholds.** Scaling at 90% utilisation means scaling when latency has already blown up.
- **Retries.** Retries add load. Near the knee of the curve they push utilisation over 100% and the queue never drains: a retry storm.
- **Batch and background work.** Throughput-oriented systems can run hot; latency-oriented ones cannot.

## Limits of the model

Real traffic is often burstier than Poisson, which makes queues worse. Several servers sharing one queue (M/M/c) behave much better than one server at the same utilisation. Timeouts, load shedding and backpressure cap the queue instead of letting it grow forever. But the main lesson survives every refinement: **as utilisation approaches 100%, waiting time grows without bound**.
