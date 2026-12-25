//! Combinação de peças dentro de um orçamento, sempre medida em conjunto.

use crate::Result;
use std::collections::HashSet;

/// Uma peça num espaço, com o preço e o ganho dela sozinha.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Candidate {
    pub item: usize,
    pub slot: String,
    pub price: f64,
    pub gain: f64,
}

impl Candidate {
    fn clashes(&self, other: &Candidate) -> bool {
        self.item == other.item || self.slot == other.slot
    }

    // Uma peça grátis vem antes de todas.
    fn worth(&self) -> f64 {
        self.gain / self.price.max(1e-9)
    }
}

/// Cada peça no espaço em que rende mais entre os livres; nada quando elas não cabem juntas.
pub(crate) fn together(candidates: &[Candidate]) -> Option<Vec<usize>> {
    let mut items: Vec<usize> = candidates.iter().map(|c| c.item).collect();
    items.sort_unstable();
    items.dedup();
    // Quem tem menos espaços escolhe primeiro.
    items.sort_by_key(|item| candidates.iter().filter(|c| c.item == *item).count());
    let mut set: Vec<usize> = Vec::new();
    for item in items {
        let free =
            (0..candidates.len()).filter(|&i| candidates[i].item == item && set.iter().all(|&j| !candidates[i].clashes(&candidates[j])));
        set.push(free.max_by(|&a, &b| candidates[a].gain.total_cmp(&candidates[b].gain))?);
    }
    Some(set)
}

/// Conjuntos com a peça nova: no lugar das que disputam com ela, e também sem cada uma das outras.
fn with_piece(candidates: &[Candidate], set: &[usize], new: usize, budget: f64) -> Vec<Vec<usize>> {
    let price = |set: &[usize]| set.iter().map(|&i| candidates[i].price).sum::<f64>();
    let free = |set: &[usize], i: usize| set.iter().all(|&j| !candidates[i].clashes(&candidates[j]));
    let (mut kept, evicted): (Vec<usize>, Vec<usize>) = set.iter().partition(|&&i| !candidates[i].clashes(&candidates[new]));
    kept.push(new);
    // Um anel que perdeu o lugar pode ir para a outra mão.
    for old in evicted {
        let other = (0..candidates.len()).find(|&i| candidates[i].item == candidates[old].item && free(&kept, i));
        kept.extend(other);
    }
    let without = |gone: usize| kept.iter().copied().filter(|&i| i != gone).collect::<Vec<_>>();
    let mut sets: Vec<Vec<usize>> = kept.iter().filter(|&&i| i != new).map(|&i| without(i)).collect();
    sets.insert(0, kept);
    // shortcut: tira só uma peça por vez para caber; a nova sozinha cobre o caso em que ela leva quase tudo
    sets.push(vec![new]);
    sets.retain(|set| price(set) <= budget);
    sets.iter_mut().for_each(|set| set.sort_unstable());
    sets
}

/// Começa pelo melhor ganho por preço e troca peças enquanto o conjunto melhorar.
///
/// `measure` dá o ganho do conjunto inteiro, ou nada quando ele não pode ser equipado.
/// shortcut: é uma aproximação com até `tries` medições; medir todas as combinações se a lista for sempre curta.
pub(crate) fn combine(
    candidates: &[Candidate],
    budget: f64,
    tries: usize,
    mut measure: impl FnMut(&[usize]) -> Result<Option<f64>>,
) -> Result<Vec<usize>> {
    let mut order: Vec<usize> = (0..candidates.len()).filter(|&i| candidates[i].price <= budget).collect();
    order.sort_by(|&a, &b| candidates[b].worth().total_cmp(&candidates[a].worth()));
    let (mut best, mut best_gain, mut seen) = (Vec::new(), 0.0, HashSet::new());
    loop {
        let before = best.clone();
        for &new in &order {
            for set in with_piece(candidates, &best, new, budget) {
                if !seen.insert(set.clone()) {
                    continue;
                }
                if seen.len() > tries {
                    return Ok(best);
                }
                if let Some(gain) = measure(&set)?.filter(|gain| *gain > best_gain + 1e-6) {
                    (best, best_gain) = (set, gain);
                    break;
                }
            }
        }
        if best == before {
            return Ok(best);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn piece(item: usize, slot: &str, price: f64, gain: f64) -> Candidate {
        Candidate { item, slot: slot.into(), price, gain }
    }

    #[test]
    fn the_budget_and_the_joint_measure_decide() {
        let pieces =
            [piece(0, "Gloves", 1.0, 5.0), piece(1, "Boots", 8.0, 12.0), piece(2, "Belt", 3.0, 6.0), piece(3, "Helmet", 50.0, 90.0)];
        let sum = |set: &[usize]| Ok(Some(set.iter().map(|&i| pieces[i].gain).sum()));
        assert_eq!(combine(&pieces, 9.0, 100, sum).unwrap(), [0, 1]);
        // As duas primeiras juntas perdem o que ganham sozinhas.
        let clash =
            |set: &[usize]| Ok(Some(if set.contains(&0) && set.contains(&1) { 1.0 } else { set.iter().map(|&i| pieces[i].gain).sum() }));
        assert_eq!(combine(&pieces, 12.0, 100, clash).unwrap(), [1, 2]);
        assert!(combine(&pieces, 0.5, 100, sum).unwrap().is_empty());
        assert!(combine(&pieces, 9.0, 100, |_| Ok(None)).unwrap().is_empty());
    }

    #[test]
    fn one_piece_per_slot() {
        let rings = [piece(0, "Ring 1", 1.0, 9.0), piece(0, "Ring 2", 1.0, 5.0), piece(1, "Ring 1", 1.0, 8.0)];
        assert_eq!(together(&rings), Some(vec![2, 1]));
        assert_eq!(together(&[piece(0, "Belt", 1.0, 9.0), piece(1, "Belt", 1.0, 5.0)]), None);
        let sum = |set: &[usize]| Ok(Some(set.iter().map(|&i| rings[i].gain).sum()));
        assert_eq!(combine(&rings, 2.0, 100, sum).unwrap(), [1, 2]);
    }
}
