<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Objects\MapRules;

/**
 * The reward vocabulary: every reward icon is {type, amount} with one of these types. GainRewardAction resolves them;
 * later phases add their own types (sample, sketch, letter, ...) there.
 *  - coin, container, tool, points
 *  - taxonomy (steps), lens (an upgraded lens from the display)
 *  - lecture_<green|orange|purple>, lecture_any (tricolour: the player picks the track per lecture)
 *  - knowledge_<type> (Constants::KNOWLEDGE), knowledge_<realm> (any phylum of a realm), knowledge_any
 *  - tool_or_container (magnifier bonus)
 *  - lecture_two (1 lecture on each of two different tracks), location_reward (the reward of a visited sample
 *    location), buy_sample (pay to take a visited location's sample), research_corner (research any sample corner
 *    without the researcher), explore / research (that basic action, amount times)
 * Types of later phases (sketch, letter, voyage, plant, ...) are logged as not implemented yet.
 */
class Rewards
{
    const array REALMS = [
        'vertebrate' => ['anatomy', 'behavior', 'environment'],
        'plant' => ['structure', 'growth', 'soil'],
        'invertebrate' => ['morphology', 'development', 'nutrition'],
    ];

    /** A reward as stored in the data: a knowledge corner is its type string, others {type, amount} (array or object). */
    public static function normalise(mixed $reward): array
    {
        if (is_string($reward)) {
            return ['type' => $reward, 'amount' => 1];
        }
        $reward = (array)$reward;
        return ['type' => (string)$reward['type'], 'amount' => (int)($reward['amount'] ?? 1)];
    }

    /** Player counter changed directly by a reward type, or null. */
    public static function counterFor(string $type): ?string
    {
        return match (true) {
            $type === 'coin' => Constants::COUNTER_COINS,
            $type === 'container' => Constants::COUNTER_CONTAINERS,
            $type === 'tool' => Constants::COUNTER_TOOLS,
            $type === 'taxonomy' => Constants::COUNTER_TAXONOMY,
            str_starts_with($type, 'lecture_') && in_array(substr($type, 8), Constants::TRACKS, true) => $type,
            default => null,
        };
    }

    /** The options of a reward that needs a choice (one unit at a time), or null. @return string[]|null reward types */
    public static function choices(string $type): ?array
    {
        if ($type === 'tool_or_container') {
            return ['tool', 'container'];
        }
        if ($type === 'lecture_any') {
            return array_map(fn($t) => 'lecture_' . $t, Constants::TRACKS);
        }
        if ($type === 'knowledge_any') {
            return array_map(fn($k) => 'knowledge_' . $k, Constants::KNOWLEDGE);
        }
        if (str_starts_with($type, 'knowledge_') && isset(self::REALMS[substr($type, 10)])) {
            return array_map(fn($k) => 'knowledge_' . $k, self::REALMS[substr($type, 10)]);
        }
        return null;
    }

    /** Translatable name of a counter (log args). */
    public static function counterName(string $counter): string
    {
        return match (true) {
            $counter === Constants::COUNTER_COINS => clienttranslate('coin(s)'),
            $counter === Constants::COUNTER_CONTAINERS => clienttranslate('container(s)'),
            $counter === Constants::COUNTER_TOOLS => clienttranslate('tool(s)'),
            $counter === Constants::COUNTER_TAXONOMY => clienttranslate('taxonomy step(s)'),
            $counter === Constants::COUNTER_LECTURE_ . 'green' => clienttranslate('green lecture(s)'),
            $counter === Constants::COUNTER_LECTURE_ . 'orange' => clienttranslate('orange lecture(s)'),
            $counter === Constants::COUNTER_LECTURE_ . 'purple' => clienttranslate('purple lecture(s)'),
            str_starts_with($counter, Constants::COUNTER_KNOWLEDGE_) => clienttranslate('knowledge'),
            default => $counter,
        };
    }

    /** Translatable name of a reward type (descriptions, buttons). */
    public static function typeName(string $type): string
    {
        // choice options of location rewards / bought samples / researched corners carry their target after a colon
        if (str_starts_with($type, 'location:') || str_starts_with($type, 'buy:')) {
            return MapRules::fromInputKey(substr($type, strpos($type, ':') + 1)); // location names are language independent
        }
        if (str_starts_with($type, 'corner:')) {
            return clienttranslate('sample corner');
        }
        return match ($type) {
            'lecture_two' => clienttranslate('lectures on two different tracks'),
            'letter_draw' => clienttranslate('a letter from the deck'),
            'letter_send' => clienttranslate('send a written letter'),
            'sketch_trigger' => clienttranslate('trigger a sketch'),
            'location_reward' => clienttranslate('a visited location\'s reward'),
            'buy_sample' => clienttranslate('a visited location\'s sample'),
            'research_corner' => clienttranslate('research a sample corner'),
            'explore' => clienttranslate('Explore'),
            'research' => clienttranslate('Research'),
            'points' => clienttranslate('point(s)'),
            'lens' => clienttranslate('upgraded lens'),
            'lecture_any' => clienttranslate('lecture(s) on any track'),
            'tool_or_container' => clienttranslate('a tool or a container'),
            'knowledge_any' => clienttranslate('any knowledge'),
            'knowledge_vertebrate' => clienttranslate('vertebrate knowledge'),
            'knowledge_plant' => clienttranslate('plant knowledge'),
            'knowledge_invertebrate' => clienttranslate('invertebrate knowledge'),
            'knowledge_anatomy' => clienttranslate('anatomy knowledge'),
            'knowledge_behavior' => clienttranslate('behavior knowledge'),
            'knowledge_environment' => clienttranslate('environment knowledge'),
            'knowledge_structure' => clienttranslate('structure knowledge'),
            'knowledge_growth' => clienttranslate('growth knowledge'),
            'knowledge_soil' => clienttranslate('soil knowledge'),
            'knowledge_morphology' => clienttranslate('morphology knowledge'),
            'knowledge_development' => clienttranslate('development knowledge'),
            'knowledge_nutrition' => clienttranslate('nutrition knowledge'),
            default => self::counterFor($type) !== null ? self::counterName((string)self::counterFor($type)) : $type,
        };
    }

    /** Translatable name of a basic lens action (LENS_*). */
    public static function lensActionName(?int $lens): string
    {
        return match ($lens) {
            Constants::LENS_EXPLORE => clienttranslate('Explore'),
            Constants::LENS_RESEARCH => clienttranslate('Research'),
            Constants::LENS_CORRESPOND => clienttranslate('Correspond'),
            Constants::LENS_GROW => clienttranslate('Grow'),
            Constants::LENS_SAIL => clienttranslate('Sail'),
            Constants::LENS_WILD => clienttranslate('Wild'),
            default => clienttranslate('Upgraded lens'),
        };
    }

    public static function instrumentName(string $instrument): string
    {
        return match ($instrument) {
            Constants::INSTRUMENT_GLASSES => clienttranslate('glasses'),
            Constants::INSTRUMENT_MAGNIFIER => clienttranslate('magnifier'),
            Constants::INSTRUMENT_MICROSCOPE => clienttranslate('microscope'),
            default => clienttranslate('crate'),
        };
    }
}
