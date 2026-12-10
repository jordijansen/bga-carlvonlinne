<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

use Bga\GameFramework\Components\ItemManager\Item;
use Bga\GameFramework\Components\ItemManager\ItemField;
use Bga\GameFramework\Components\ItemManager\ItemFieldKind;
use Bga\Games\carlvonlinne\Constants;
use JsonSerializable;

/** Book, voyage and letter cards. Static data from ComponentData by type + typeArg (= sprite index + 1). */
#[Item('card')]
class Card implements JsonSerializable
{
    #[ItemField(kind: ItemFieldKind::ID)]
    public int $id;

    #[ItemField(kind: ItemFieldKind::LOCATION, locationIndex: 0)]
    public string $location;

    #[ItemField(kind: ItemFieldKind::LOCATION, locationIndex: 1)]
    public ?string $locationArg = null;

    #[ItemField(kind: ItemFieldKind::ORDER)]
    public int $order;

    #[ItemField]
    public string $type;

    #[ItemField]
    public int $typeArg;

    public function getData(): array
    {
        return match ($this->type) {
            Constants::CARD_BOOK => ComponentData::books()[$this->typeArg] ?? [],
            Constants::CARD_VOYAGE => ComponentData::voyages()[$this->typeArg] ?? [],
            Constants::CARD_LETTER => ComponentData::letters()[$this->typeArg] ?? [],
            default => [],
        };
    }

    /** Only visible cards are serialized: decks are sent as counts, other players' hands as handCount (Game::getAllDatas). */
    public function jsonSerialize(): array
    {
        // item fields last: static data must never override id / location / ...
        return [...$this->getData(), ...get_object_vars($this)];
    }
}
