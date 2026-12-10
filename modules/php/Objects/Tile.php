<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

use Bga\GameFramework\Components\ItemManager\Item;
use Bga\GameFramework\Components\ItemManager\ItemField;
use Bga\GameFramework\Components\ItemManager\ItemFieldKind;
use Bga\Games\carlvonlinne\Constants;
use JsonSerializable;

/**
 * Every tile / token that moves between locations (samples, sketches, lenses, flowers, board tiles).
 * Static data comes from ComponentData by type + typeArg (typeArg = sprite index + 1); behaviour per
 * component is added later (subclasses via the manager's classNameResolver once a kind needs it).
 */
#[Item('tile')]
class Tile implements JsonSerializable
{
    #[ItemField(kind: ItemFieldKind::ID)]
    public int $id;

    #[ItemField(kind: ItemFieldKind::LOCATION, locationIndex: 0)]
    public string $location;

    /** Player id or slot index, depending on $location. */
    #[ItemField(kind: ItemFieldKind::LOCATION, locationIndex: 1)]
    public ?string $locationArg = null;

    /** Position inside a player area (library space "x,y", instrument), or null. */
    #[ItemField(kind: ItemFieldKind::LOCATION, locationIndex: 2)]
    public ?string $position = null;

    #[ItemField(kind: ItemFieldKind::ORDER)]
    public int $order;

    #[ItemField]
    public string $type;

    #[ItemField]
    public int $typeArg;

    /** Owning player id for player components (basic lenses, flowers), null otherwise. */
    #[ItemField]
    public ?int $owner = null;

    /** Flipped side (cultivated flower, sample orientation 0-3), 0 = printed / light side. */
    #[ItemField]
    public int $side = 0;

    public function getData(): array
    {
        return match ($this->type) {
            Constants::TILE_SAMPLE => ComponentData::samples()[$this->typeArg] ?? [],
            Constants::TILE_EXOTIC_SAMPLE => ComponentData::exoticSamples()[$this->typeArg] ?? [],
            Constants::TILE_STARTING_SAMPLE => ComponentData::startingSamples()[$this->typeArg] ?? [],
            default => [],
        };
    }

    public function jsonSerialize(): array
    {
        // item fields last: static data must never override id / location / ...
        return [...$this->getData(), ...get_object_vars($this)];
    }
}
