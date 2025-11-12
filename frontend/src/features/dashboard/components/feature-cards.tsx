import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { FeatureCardType } from "../types";

interface FeatureCardsProps {
  cards: FeatureCardType[];
}

export function FeatureCards({ cards }: FeatureCardsProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userRole = user?.userType || "";

  // Filter cards based on user role
  const filteredCards = cards.filter((card) => {
    return card.roles.includes(userRole) || card.roles.includes("all");
  });

  const handleCardClick = (path: string) => {
    navigate(path);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {filteredCards.map((card) => (
        <Card
          key={card.key}
          variant="interactive"
          className="overflow-hidden border border-border hover:border-accent/40 transition-all duration-300 shadow-sm hover:shadow-md"
          onClick={() => handleCardClick(card.path)}
        >
          <CardHeader className="pb-2 bg-gradient-to-r from-primary/5 to-transparent">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-primary/10 text-primary">
                {typeof card.icon === "function" ? card.icon() : card.icon}
              </div>
              <CardTitle className="text-lg text-primary">
                {card.title}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pb-2 pt-4">
            <p className="text-muted-foreground text-sm">{card.description}</p>
          </CardContent>
          <CardFooter className="pt-2 pb-4 flex justify-between items-center">
            <div className="w-1 h-6 bg-accent/80 rounded-full mr-2"></div>
            <Button variant="ghost" size="sm" className="ml-auto group">
              <span className="flex items-center text-primary group-hover:text-accent transition-colors">
                Access{" "}
                <ChevronRight className="h-4 w-4 ml-1 transition-transform group-hover:translate-x-1" />
              </span>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
