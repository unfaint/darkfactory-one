## The problem

You have a huge set: every URL a crawler has visited, every username taken, every key stored on disk. You need to ask "is X in the set?" millions of times per second, and you can't afford to keep the whole set in memory.

A **Bloom filter** answers that question using a few bits per item, regardless of how large the items are. The price: it can occasionally say "yes" when the true answer is "no". It never says "no" when the answer is "yes".

## How it works

A Bloom filter is an array of **m** bits, all starting at 0, plus **k** hash functions.

- **Add an item:** hash it k times. Each hash picks one bit position. Set those k bits to 1.
- **Check an item:** hash it the same k ways and look at those bits.
  - If **any** bit is 0, the item was **definitely never added**.
  - If **all** bits are 1, the item was **probably added**, or its bits happen to have been set by other items. That case is a **false positive**.

## What to try above

- **The filter starts with five fruits in it. Type other words**, such as `pear`, `melon` or `kiwi`. Each word's bits get circled: a green circle around a bit that is already 1, a red circle around a bit that is still 0.
- **Find a false positive.** Keep m at 32 and add a few more words. Soon some word you never added will get only green circles: the filter says "probably yes" and is wrong.
- **Increase m.** With more bits, collisions get rarer and false positives disappear.
- **Change k.** With k = 1 a single collision fools the filter. With k = 6 the small array fills up fast. The best value is somewhere in between.

## Sizing a real filter

For **n** items in **m** bits with **k** hash functions, the expected false-positive rate is:

$$
p \approx \left(1 - e^{-kn/m}\right)^{k}
$$

The best number of hash functions is:

$$
k^{*} = \frac{m}{n} \ln 2
$$

And to hit a target rate **p** with optimal k, you need:

$$
m = -\frac{n \ln p}{(\ln 2)^2}
$$

That is about **9.6 bits per item for 1%** and **14.4 for 0.1%**.

So **10 million items at 1% need about 12 MB**, whether each item is a 10-byte ID or a 2-kilobyte URL. Use the sizing calculator above to try your own numbers.

## Where Bloom filters are used

- **Databases and storage engines** such as Cassandra, RocksDB and HBase keep a Bloom filter per on-disk file. Before reading a file from disk, they check the filter and skip files that definitely don't contain the key.
- **Web browsers** have used Bloom filters to check URLs against a list of known malicious sites without downloading the whole list.
- **CDNs and caches** use them to avoid caching "one-hit wonders": an object is only cached the second time it is requested.
- **Distributed joins** send a compact filter of keys to other nodes instead of the keys themselves.

## Limits

- **No deletions.** Clearing an item's bits could clear bits that belong to other items. Counting Bloom filters and cuckoo filters solve this at some extra cost.
- **Fixed capacity.** If you add far more items than planned, the false-positive rate climbs toward 100%. Scalable Bloom filters add new layers as they fill up.
- **No listing.** You can't get the items back out; the filter only answers membership questions.
