//! A luta no tempo: o motor mede cada estado, e aqui se decide quando cada um acontece. Sem sorteio.

/// Uma luta mais longa que isto não ajuda a comparar nada.
pub(crate) const LONGEST: f64 = 600.0;
const TINY: f64 = 1e-9;

/// Quando um efeito está ativo, em segundos. A recarga conta a partir do uso.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub(crate) struct Timing {
    pub(crate) start: f64,
    /// Sem duração, fica ativo até o fim da luta.
    pub(crate) up: Option<f64>,
    /// Sem repetição, acontece uma vez só.
    pub(crate) every: Option<f64>,
    pub(crate) uses: Option<u32>,
}

impl Timing {
    pub(crate) const ALWAYS: Self = Self { start: 0.0, up: None, every: None, uses: None };
    pub(crate) const NEVER: Self = Self { start: 0.0, up: Some(0.0), every: None, uses: None };

    /// Se o efeito vai e volta, e por isso multiplica os estados a medir.
    pub(crate) fn changes(&self) -> bool {
        let renewed = self.uses.is_none() && self.every.is_some_and(|every| Some(every) <= self.up);
        self.up != Some(0.0) && (self.start > 0.0 || self.up.is_some() && !renewed)
    }

    /// Se está ativo em `t` e quando isso muda.
    fn at(&self, t: f64) -> (bool, f64) {
        if t + TINY < self.start {
            return (false, self.start);
        }
        let Some(up) = self.up else { return (true, f64::INFINITY) };
        if up <= 0.0 {
            return (false, f64::INFINITY);
        }
        // Usar de novo antes de acabar só renova, então o período nunca é menor que a duração.
        let period = self.every.map_or(f64::INFINITY, |every| every.max(up));
        let turn = if period.is_finite() { ((t - self.start) / period + TINY).floor() } else { 0.0 };
        let last = self.uses.map_or(f64::INFINITY, f64::from).min(if period.is_finite() { f64::INFINITY } else { 1.0 }) - 1.0;
        if turn > last {
            return (false, f64::INFINITY);
        }
        let from = self.start + if turn > 0.0 { turn * period } else { 0.0 };
        if t + TINY < from + up {
            (true, from + up)
        } else {
            (false, if turn < last { from + period } else { f64::INFINITY })
        }
    }
}

/// O que o motor mediu num estado.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub(crate) struct Rates {
    pub(crate) dps: f64,
    pub(crate) pool: f64,
    pub(crate) cost: f64,
    pub(crate) gain: f64,
}

/// Frasco de mana, usado assim que a recuperação inteira cabe.
// shortcut: só as cargas do começo; somar as que a luta gera se alguém pedir
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct ManaFlask {
    pub(crate) duration: f64,
    pub(crate) gradual: f64,
    pub(crate) instant: f64,
    pub(crate) uses: u32,
}

/// Estado: um bit por efeito ativo, e se o alvo está com pouca vida.
pub(crate) type State = (u64, bool);

#[derive(Debug, Clone, Default)]
pub(crate) struct Plan {
    pub(crate) effects: Vec<Timing>,
    pub(crate) flasks: Vec<ManaFlask>,
    /// Parte final da vida do alvo que conta como pouca vida.
    pub(crate) threshold: f64,
    pub(crate) endless_mana: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Segment {
    pub(crate) from: f64,
    pub(crate) to: f64,
    pub(crate) dps: f64,
    pub(crate) state: State,
    /// A mana não paga o ritmo inteiro.
    pub(crate) starved: bool,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct Timeline {
    pub(crate) segments: Vec<Segment>,
    pub(crate) damage: f64,
    pub(crate) killed: bool,
}

impl Timeline {
    pub(crate) fn seconds(&self) -> f64 {
        self.segments.last().map_or(0.0, |s| s.to)
    }

    pub(crate) fn average(&self) -> f64 {
        self.between(0.0, self.seconds())
    }

    /// Dano médio por segundo num trecho.
    pub(crate) fn between(&self, from: f64, to: f64) -> f64 {
        let damage: f64 = self.segments.iter().map(|s| (s.to.min(to) - s.from.max(from)).max(0.0) * s.dps).sum();
        if to > from {
            damage / (to - from)
        } else {
            0.0
        }
    }
}

impl Plan {
    fn at(&self, t: f64) -> (u64, f64) {
        self.effects.iter().enumerate().fold((0, f64::INFINITY), |(mask, next), (i, effect)| {
            let (on, change) = effect.at(t);
            (mask | u64::from(on) << i, next.min(change))
        })
    }

    /// Cada combinação de efeitos que aparece até `horizon`, uma vez.
    pub(crate) fn states(&self, horizon: f64) -> Vec<u64> {
        let (mut t, mut found) = (0.0, Vec::new());
        while t < horizon {
            let (mask, next) = self.at(t);
            if !found.contains(&mask) {
                found.push(mask);
            }
            t = next;
        }
        found
    }

    /// Luta contra um alvo com `life` de vida, até ele cair ou o tempo máximo acabar.
    pub(crate) fn run(&self, life: f64, rates: &impl Fn(State) -> Rates) -> Timeline {
        let mut out = Timeline::default();
        let (mut t, mut left) = (0.0, life);
        let mut mana = rates((self.at(0.0).0, false)).pool;
        let mut flasks: Vec<(ManaFlask, f64)> = self.flasks.iter().map(|f| (*f, 0.0)).collect();
        while t < LONGEST - TINY && left > life * TINY {
            let low = left <= life * self.threshold * (1.0 + TINY);
            let (mask, change) = self.at(t);
            let now = rates((mask, low));
            mana = mana.min(now.pool);
            let mut until = change.min(LONGEST);
            let mut gain = now.gain;
            let mut press_at = None;
            // Um frasco por vez: o segundo espera o primeiro acabar.
            let mut busy = flasks.iter().any(|(_, ends)| *ends > t + TINY);
            for (flask, ends) in &mut flasks {
                let room = (now.pool - flask.gradual - flask.instant).max(0.0);
                if !busy && flask.uses > 0 && now.cost > now.gain && mana <= room + TINY {
                    (*ends, flask.uses) = (t + flask.duration, flask.uses - 1);
                    mana += flask.instant;
                    busy = true;
                }
                if *ends > t + TINY {
                    gain += flask.gradual / flask.duration;
                    until = until.min(*ends);
                } else if !busy && flask.uses > 0 && mana > room {
                    press_at = Some(press_at.map_or(room, |at: f64| at.max(room)));
                }
            }
            let drain = if self.endless_mana { 0.0 } else { now.cost - gain };
            let starved = drain > TINY && mana <= TINY;
            let dps = if starved { now.dps * gain.max(0.0) / now.cost } else { now.dps };
            if drain > 0.0 && !starved {
                until = until.min(t + mana / drain);
                if let Some(at) = press_at {
                    until = until.min(t + (mana - at) / drain);
                }
            }
            if dps > 0.0 {
                until = until.min(t + (left - if low { 0.0 } else { life * self.threshold }) / dps);
            }
            // Um passo menor que a precisão do número não pode prender a conta no mesmo instante.
            let until = until.max(t + TINY);
            let spent = until - t;
            if !starved {
                mana = (mana - drain * spent).clamp(0.0, now.pool);
            }
            left -= dps * spent;
            let state = (mask, low);
            match out.segments.last_mut() {
                Some(last) if last.state == state && last.starved == starved && (last.dps - dps).abs() < TINY => last.to = until,
                _ => out.segments.push(Segment { from: t, to: until, dps, state, starved }),
            }
            t = until;
        }
        out.damage = life - left.max(0.0);
        out.killed = left <= life * TINY;
        out
    }

    /// Luta de `seconds`: o alvo tem a vida que cai exatamente nesse tempo.
    pub(crate) fn run_for(&self, seconds: f64, rates: &impl Fn(State) -> Rates) -> Timeline {
        let best = [false, true].iter().flat_map(|&low| self.states(seconds).into_iter().map(move |mask| rates((mask, low)).dps));
        let (mut from, mut to) = (0.0, best.fold(0.0, f64::max) * seconds);
        for _ in 0..50 {
            let life = f64::midpoint(from, to);
            let fight = self.run(life, rates);
            if fight.killed && fight.seconds() <= seconds {
                from = life;
            } else {
                to = life;
            }
        }
        let mut fight = self.run(from, rates);
        if let Some(last) = fight.segments.last_mut().filter(|s| (s.to - seconds).abs() < 1e-3) {
            last.to = seconds;
        }
        fight
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STEADY: Rates = Rates { dps: 100.0, pool: 100.0, cost: 0.0, gain: 0.0 };
    const FOUR_OF_TEN: Timing = Timing { start: 0.0, up: Some(4.0), every: Some(10.0), uses: None };

    fn doubled((mask, _): State) -> Rates {
        Rates { dps: if mask & 1 == 1 { 200.0 } else { 100.0 }, ..STEADY }
    }

    fn plan(effect: Timing) -> Plan {
        Plan { effects: vec![effect], ..Plan::default() }
    }

    fn pieces(fight: &Timeline) -> Vec<(f64, f64, f64)> {
        let round = |n: f64| (n * 1e4).round() / 1e4;
        fight.segments.iter().map(|s| (round(s.from), round(s.to), round(s.dps))).collect()
    }

    #[test]
    fn an_effect_that_ends_lowers_the_damage_until_it_is_back() {
        let fight = plan(FOUR_OF_TEN);
        // 4 s a 200 e 6 s a 100: 1400 de dano a cada 10 s
        let cycle = fight.run(2800.0, &doubled);
        assert_eq!(pieces(&cycle), [(0.0, 4.0, 200.0), (4.0, 10.0, 100.0), (10.0, 14.0, 200.0), (14.0, 20.0, 100.0)]);
        assert!(cycle.killed && (cycle.average() - 140.0).abs() < 1e-6);
        assert_eq!(fight.states(LONGEST), [1, 0]);
        let same = fight.run_for(20.0, &doubled);
        assert!((same.damage - 2800.0).abs() < 1e-3 && same.seconds() == 20.0);
    }

    #[test]
    fn an_effect_can_start_late_happen_once_or_never_stop() {
        let once = Timing { start: 2.0, up: Some(3.0), every: None, uses: None };
        assert_eq!(pieces(&plan(once).run(1000.0, &doubled)), [(0.0, 2.0, 100.0), (2.0, 5.0, 200.0), (5.0, 7.0, 100.0)]);
        // Recarga menor que a duração: a marca de 8 s que volta em 6 s nunca cai.
        let renewed = Timing { up: Some(8.0), every: Some(6.0), ..Timing::ALWAYS };
        assert!(!renewed.changes() && !Timing::ALWAYS.changes() && !Timing::NEVER.changes());
        assert!(once.changes() && FOUR_OF_TEN.changes());
        assert_eq!(pieces(&plan(renewed).run(4000.0, &doubled)), [(0.0, 20.0, 200.0)]);
        assert_eq!(pieces(&plan(Timing::NEVER).run(1000.0, &doubled)), [(0.0, 10.0, 100.0)]);
    }

    #[test]
    fn a_flask_ends_when_the_charges_are_gone() {
        let flask = Timing { start: 0.0, up: Some(4.0), every: Some(4.0), uses: Some(3) };
        assert!(flask.changes());
        assert_eq!(pieces(&plan(flask).run(3000.0, &doubled)), [(0.0, 12.0, 200.0), (12.0, 18.0, 100.0)]);
    }

    #[test]
    fn charges_that_take_time_to_build_raise_the_damage_later() {
        let charges = Timing { start: 5.0, ..Timing::ALWAYS };
        assert_eq!(pieces(&plan(charges).run(1500.0, &doubled)), [(0.0, 5.0, 100.0), (5.0, 10.0, 200.0)]);
    }

    #[test]
    fn without_mana_only_the_recovery_pays_for_the_skill() {
        // 100 de mana, gasta 30 e recupera 10 por segundo: acaba em 5 s e sobra um terço do ritmo
        let hungry = |_: State| Rates { cost: 30.0, gain: 10.0, ..STEADY };
        let mut fight = Plan::default();
        assert_eq!(pieces(&fight.run(600.0, &hungry)), [(0.0, 5.0, 100.0), (5.0, 8.0, 33.3333)]);
        // O frasco devolve 60 em 2 s: cabe inteiro aos 3 s, e a mana acaba 3 s mais tarde
        fight.flasks = vec![ManaFlask { duration: 2.0, gradual: 60.0, instant: 0.0, uses: 1 }];
        assert_eq!(pieces(&fight.run(900.0, &hungry)), [(0.0, 8.0, 100.0), (8.0, 11.0, 33.3333)]);
        fight.endless_mana = true;
        assert_eq!(pieces(&fight.run(900.0, &hungry)), [(0.0, 9.0, 100.0)]);
    }

    #[test]
    fn the_end_of_the_life_bar_has_its_own_damage() {
        let finish = |(_, low): State| Rates { dps: if low { 200.0 } else { 100.0 }, ..STEADY };
        let fight = Plan { threshold: 0.5, ..Plan::default() };
        assert_eq!(pieces(&fight.run(1000.0, &finish)), [(0.0, 5.0, 100.0), (5.0, 7.5, 200.0)]);
        assert_eq!(fight.run(1000.0, &finish).between(2.5, 7.5), 150.0);
    }

    #[test]
    fn a_fight_without_damage_ends_at_the_limit() {
        let nothing = Plan::default().run(1000.0, &|_| Rates::default());
        assert!(!nothing.killed && nothing.seconds() == LONGEST && nothing.average() == 0.0);
    }
}
