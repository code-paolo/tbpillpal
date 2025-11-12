import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertTriangle, Info } from "lucide-react";
import {
  weightBasedDosingService,
  ADULT_WEIGHT_BANDS,
  PEDIATRIC_WEIGHT_BANDS,
} from "./weight-based-dosing-service";

// Interface for weight band data
interface WeightBand {
  minWeight: number;
  maxWeight: number;
  dosage: string;
  notes?: string;
}

export function WeightBasedDosingPage() {
  const { toast } = useToast();
  const [patientType, setPatientType] = useState<"adult" | "pediatric">(
    "adult"
  );
  const [weight, setWeight] = useState<number>(0);
  const [recommendedDosage, setRecommendedDosage] = useState<string>("");
  const [weightBands, setWeightBands] = useState<WeightBand[]>([]);

  // Load weight bands on component mount or when patient type changes
  useEffect(() => {
    // Convert weight bands to display format
    if (patientType === "adult") {
      const adultBands: WeightBand[] = [
        {
          minWeight: ADULT_WEIGHT_BANDS.BAND_1.min,
          maxWeight: ADULT_WEIGHT_BANDS.BAND_1.max,
          dosage: `${ADULT_WEIGHT_BANDS.BAND_1.tablets} tablets`,
          notes: "Intensive Phase: 2 tablets daily",
        },
        {
          minWeight: ADULT_WEIGHT_BANDS.BAND_2.min,
          maxWeight: ADULT_WEIGHT_BANDS.BAND_2.max,
          dosage: `${ADULT_WEIGHT_BANDS.BAND_2.tablets} tablets`,
          notes: "Intensive Phase: 3 tablets daily",
        },
        {
          minWeight: ADULT_WEIGHT_BANDS.BAND_3.min,
          maxWeight: ADULT_WEIGHT_BANDS.BAND_3.max,
          dosage: `${ADULT_WEIGHT_BANDS.BAND_3.tablets} tablets`,
          notes: "Intensive Phase: 4 tablets daily",
        },
        {
          minWeight: ADULT_WEIGHT_BANDS.BAND_4.min,
          maxWeight: 999,
          dosage: `${ADULT_WEIGHT_BANDS.BAND_4.tablets} tablets`,
          notes: "Intensive Phase: 5 tablets daily",
        },
      ];
      setWeightBands(adultBands);
    } else {
      const pediatricBands: WeightBand[] = [
        {
          minWeight: PEDIATRIC_WEIGHT_BANDS.BAND_1.min,
          maxWeight: PEDIATRIC_WEIGHT_BANDS.BAND_1.max,
          dosage: `${PEDIATRIC_WEIGHT_BANDS.BAND_1.tablets} tablet`,
          notes: "Use pediatric formulation",
        },
        {
          minWeight: PEDIATRIC_WEIGHT_BANDS.BAND_2.min,
          maxWeight: PEDIATRIC_WEIGHT_BANDS.BAND_2.max,
          dosage: `${PEDIATRIC_WEIGHT_BANDS.BAND_2.tablets} tablets`,
          notes: "Use pediatric formulation",
        },
        {
          minWeight: PEDIATRIC_WEIGHT_BANDS.BAND_3.min,
          maxWeight: PEDIATRIC_WEIGHT_BANDS.BAND_3.max,
          dosage: `${PEDIATRIC_WEIGHT_BANDS.BAND_3.tablets} tablets`,
          notes: "Use pediatric formulation",
        },
        {
          minWeight: PEDIATRIC_WEIGHT_BANDS.BAND_4.min,
          maxWeight: PEDIATRIC_WEIGHT_BANDS.BAND_4.max,
          dosage: `${PEDIATRIC_WEIGHT_BANDS.BAND_4.tablets} tablets`,
          notes: "Consider adult formulation if appropriate",
        },
      ];
      setWeightBands(pediatricBands);
    }
  }, [patientType]);

  const calculateDosage = () => {
    if (weight <= 0) {
      toast({
        title: "Invalid weight",
        description: "Please enter a valid weight greater than 0",
        variant: "destructive",
      });
      return;
    }

    try {
      const isAdult = patientType === "adult";
      const tablets = weightBasedDosingService.calculateDosage(weight, isAdult);
      const weightBand = weightBasedDosingService.getWeightBand(
        weight,
        isAdult
      );

      const dosageText = `${tablets} tablet${
        tablets > 1 ? "s" : ""
      } daily (${weightBand} weight band)`;
      setRecommendedDosage(dosageText);

      toast({
        title: "Dosage calculated",
        description: `Recommended dosage for ${weight}kg: ${dosageText}`,
      });
    } catch (error) {
      toast({
        title: "Calculation error",
        description:
          error instanceof Error ? error.message : "Failed to calculate dosage",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">
          Weight-Based Dosing
        </h1>
      </div>

      <Tabs defaultValue="calculator" className="space-y-4">
        <TabsList>
          <TabsTrigger value="calculator">Dosage Calculator</TabsTrigger>
          <TabsTrigger value="reference">Reference Tables</TabsTrigger>
        </TabsList>

        <TabsContent value="calculator" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Calculate Medication Dosage</CardTitle>
              <CardDescription>
                Calculate the recommended TB medication dosage based on patient
                weight
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col space-y-4 sm:flex-row sm:space-y-0 sm:space-x-4">
                <div className="space-y-2">
                  <Label htmlFor="patient-type">Patient Type</Label>
                  <div className="flex space-x-2">
                    <Button
                      variant={patientType === "adult" ? "default" : "outline"}
                      onClick={() => setPatientType("adult")}
                    >
                      Adult
                    </Button>
                    <Button
                      variant={
                        patientType === "pediatric" ? "default" : "outline"
                      }
                      onClick={() => setPatientType("pediatric")}
                    >
                      Pediatric
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 sm:w-1/3">
                  <Label htmlFor="weight">Weight (kg)</Label>
                  <div className="flex space-x-2">
                    <Input
                      id="weight"
                      type="number"
                      placeholder="Enter weight"
                      value={weight || ""}
                      onChange={(e) => setWeight(Number(e.target.value))}
                    />
                    <Button onClick={calculateDosage}>Calculate</Button>
                  </div>
                </div>
              </div>

              {recommendedDosage && (
                <div className="mt-4 p-4 bg-primary/10 rounded-md">
                  <div className="flex items-start space-x-2">
                    <Info className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h3 className="font-medium">Recommended Dosage</h3>
                      <p className="text-lg font-semibold mt-1">
                        {recommendedDosage}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 p-4 bg-amber-50 rounded-md">
                <div className="flex items-start space-x-2">
                  <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5" />
                  <div>
                    <h3 className="font-medium text-amber-800">
                      Important Note
                    </h3>
                    <p className="text-sm text-amber-700 mt-1">
                      This calculator provides a recommendation based on weight
                      bands. Always consult with a qualified healthcare
                      professional before finalizing medication dosages.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reference" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Reference Tables</CardTitle>
              <CardDescription>
                Weight band reference tables for TB medication dosing
              </CardDescription>
              <div className="flex space-x-2 mt-2">
                <Button
                  variant={patientType === "adult" ? "default" : "outline"}
                  onClick={() => setPatientType("adult")}
                  size="sm"
                >
                  Adult
                </Button>
                <Button
                  variant={patientType === "pediatric" ? "default" : "outline"}
                  onClick={() => setPatientType("pediatric")}
                  size="sm"
                >
                  Pediatric
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Weight Band</TableHead>
                      <TableHead>Recommended Dosage</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {weightBands.map((band, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          {band.minWeight} - {band.maxWeight} kg
                        </TableCell>
                        <TableCell>{band.dosage}</TableCell>
                        <TableCell>{band.notes || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <Separator className="my-4" />

              <div className="text-sm text-muted-foreground">
                <p className="mb-2">
                  Reference: National TB Control Program guidelines
                </p>
                <p>
                  These dosage recommendations are based on the 2HRZE/4HR
                  regimen for drug-susceptible TB.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
